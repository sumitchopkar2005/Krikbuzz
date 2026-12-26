import { beforeAll, beforeEach, describe, expect, it } from 'vitest';
import request from 'supertest';
import jwt from 'jsonwebtoken';
import type { Express } from 'express';
import { createApp } from '../../apps/api/dist/app.js';
import { prisma } from '../../packages/database/src/index';
import {
  disconnectTestDatabase,
  resetDatabase,
  seedBaseFixtures,
  TEST_ADMIN,
  TEST_FAN,
  type BaseFixtures,
} from '../helpers/fixtures';

let app: Express;
let fixtures: BaseFixtures;

beforeAll(() => {
  app = createApp();
});

beforeEach(async () => {
  await resetDatabase();
  fixtures = await seedBaseFixtures();
});

// Cleanly close the Prisma connection once this file's worker is finished.
process.on('beforeExit', () => {
  void disconnectTestDatabase();
});

function bearer(token: string): { Authorization: string } {
  return { Authorization: `Bearer ${token}` };
}

async function loginAs(email: string, password: string) {
  const response = await request(app).post('/api/auth/login').send({ email, password });
  expect(response.status).toBe(200);
  return response.body as {
    token: string;
    refreshToken: string;
    expiresIn: number;
    user: { id: string; email: string; name: string; role: 'fan' | 'admin' };
  };
}

describe('auth — signup', () => {
  it('creates a fan account, returns the evaluator envelope and sets an httpOnly refresh cookie', async () => {
    const response = await request(app).post('/api/auth/signup').send({
      email: 'New.Fan@Example.test',
      password: 'Passw0rd!',
      name: 'New Fan',
    });

    expect(response.status).toBe(201);
    expect(typeof response.body.token).toBe('string');
    expect(response.body.token.split('.')).toHaveLength(3);
    expect(response.body.user).toMatchObject({
      email: 'new.fan@example.test',
      name: 'New Fan',
      role: 'fan',
    });
    expect(typeof response.body.user.id).toBe('string');
    expect(response.body.user.passwordHash).toBeUndefined();
    expect(JSON.stringify(response.body)).not.toContain('passwordHash');

    const setCookie = response.headers['set-cookie'];
    const cookies = Array.isArray(setCookie) ? setCookie : [setCookie ?? ''];
    const refreshCookie = cookies.find((cookie) => cookie.startsWith('kb_refresh='));
    expect(refreshCookie).toBeTruthy();
    expect(refreshCookie).toContain('HttpOnly');
    expect(refreshCookie).toContain('Path=/api/auth');
    expect(refreshCookie).toContain('SameSite=Lax');

    // The raw password is never stored.
    const stored = await prisma.user.findUniqueOrThrow({
      where: { email: 'new.fan@example.test' },
      include: { preferences: true },
    });
    expect(stored.role).toBe('fan');
    expect(stored.passwordHash).not.toBe('Passw0rd!');
    expect(stored.passwordHash.startsWith('$2')).toBe(true);
    expect(stored.preferences?.liveRefreshEnabled).toBe(true);

    // The refresh token is stored hashed, not in plain text.
    const sessions = await prisma.refreshSession.findMany({ where: { userId: stored.id } });
    expect(sessions).toHaveLength(1);
    expect(sessions[0]!.tokenHash).not.toBe(response.body.refreshToken);
    expect(sessions[0]!.tokenHash).toMatch(/^[0-9a-f]{64}$/);
  });

  it('rejects duplicate emails with 409 EMAIL_TAKEN', async () => {
    const response = await request(app).post('/api/auth/signup').send({
      email: TEST_FAN.email,
      password: 'Passw0rd!',
      name: 'Duplicate Fan',
    });
    expect(response.status).toBe(409);
    expect(response.body.error.code).toBe('EMAIL_TAKEN');
  });

  it('rejects role escalation: an explicit role field fails validation and creates no account', async () => {
    const response = await request(app).post('/api/auth/signup').send({
      email: 'wannabe.admin@example.test',
      password: 'Passw0rd!',
      name: 'Wannabe Admin',
      role: 'admin',
    });
    expect(response.status).toBe(422);
    expect(response.body.error.code).toBe('VALIDATION_ERROR');
    const user = await prisma.user.findUnique({ where: { email: 'wannabe.admin@example.test' } });
    expect(user).toBeNull();
  });

  it('validates the signup payload', async () => {
    const badEmail = await request(app)
      .post('/api/auth/signup')
      .send({ email: 'nope', password: 'Passw0rd!', name: 'Bad Email' });
    expect(badEmail.status).toBe(422);
    expect(badEmail.body.error.code).toBe('VALIDATION_ERROR');

    const weakPassword = await request(app)
      .post('/api/auth/signup')
      .send({ email: 'weak@example.test', password: 'short', name: 'Weak Pass' });
    expect(weakPassword.status).toBe(422);

    const shortName = await request(app)
      .post('/api/auth/signup')
      .send({ email: 'short@example.test', password: 'Passw0rd!', name: 'X' });
    expect(shortName.status).toBe(422);
  });
});

describe('auth — login, tokens and /me', () => {
  it('logs in seeded accounts and returns token + user', async () => {
    const admin = await loginAs(TEST_ADMIN.email, TEST_ADMIN.password);
    expect(admin.user).toMatchObject({ email: TEST_ADMIN.email, role: 'admin', name: TEST_ADMIN.name });
    expect(typeof admin.token).toBe('string');
    expect(admin.expiresIn).toBe(900);

    const fan = await loginAs(TEST_FAN.email, TEST_FAN.password);
    expect(fan.user.role).toBe('fan');
  });

  it('rejects wrong passwords and unknown emails with the same generic error', async () => {
    const wrong = await request(app)
      .post('/api/auth/login')
      .send({ email: TEST_ADMIN.email, password: 'WrongPassword1' });
    expect(wrong.status).toBe(401);
    expect(wrong.body.error.code).toBe('INVALID_CREDENTIALS');

    const unknown = await request(app)
      .post('/api/auth/login')
      .send({ email: 'ghost@example.test', password: 'WrongPassword1' });
    expect(unknown.status).toBe(401);
    expect(unknown.body.error.code).toBe('INVALID_CREDENTIALS');
    expect(unknown.body.error.message).toBe(wrong.body.error.message);
  });

  it('rejects extra fields on login', async () => {
    const response = await request(app)
      .post('/api/auth/login')
      .send({ email: TEST_FAN.email, password: TEST_FAN.password, role: 'admin' });
    expect(response.status).toBe(422);
  });

  it('guards /api/auth/me: missing, malformed, expired and wrong-secret tokens are rejected', async () => {
    const missing = await request(app).get('/api/auth/me');
    expect(missing.status).toBe(401);
    expect(missing.body.error.code).toBe('UNAUTHORIZED');

    const malformed = await request(app).get('/api/auth/me').set(bearer('not-a-jwt'));
    expect(malformed.status).toBe(401);
    expect(malformed.body.error.code).toBe('INVALID_TOKEN');

    const secret = process.env.JWT_SECRET!;
    const adminId = fixtures.users.admin.id;

    const expired = jwt.sign({ sub: adminId, email: TEST_ADMIN.email, role: 'admin', typ: 'access' }, secret, {
      algorithm: 'HS256',
      expiresIn: -10,
      issuer: 'krikbuzz-api',
      audience: 'krikbuzz-web',
    });
    const expiredResponse = await request(app).get('/api/auth/me').set(bearer(expired));
    expect(expiredResponse.status).toBe(401);
    expect(expiredResponse.body.error.code).toBe('TOKEN_EXPIRED');

    const forged = jwt.sign(
      { sub: adminId, email: TEST_ADMIN.email, role: 'admin', typ: 'access' },
      'a-different-secret-that-is-at-least-32-characters-long',
      { algorithm: 'HS256', expiresIn: 600, issuer: 'krikbuzz-api', audience: 'krikbuzz-web' },
    );
    const forgedResponse = await request(app).get('/api/auth/me').set(bearer(forged));
    expect(forgedResponse.status).toBe(401);
    expect(forgedResponse.body.error.code).toBe('INVALID_TOKEN');

    const wrongAudience = jwt.sign({ sub: adminId, email: TEST_ADMIN.email, role: 'admin', typ: 'access' }, secret, {
      algorithm: 'HS256',
      expiresIn: 600,
      issuer: 'krikbuzz-api',
      audience: 'someone-else',
    });
    const audienceResponse = await request(app).get('/api/auth/me').set(bearer(wrongAudience));
    expect(audienceResponse.status).toBe(401);
  });

  it('returns the current user with preferences and no secrets', async () => {
    const session = await loginAs(TEST_FAN.email, TEST_FAN.password);
    const response = await request(app).get('/api/auth/me').set(bearer(session.token));
    expect(response.status).toBe(200);
    expect(response.body.user).toMatchObject({
      id: fixtures.users.fan.id,
      email: TEST_FAN.email,
      name: TEST_FAN.name,
      role: 'fan',
    });
    expect(response.body.user.preferences).toMatchObject({
      theme: 'system',
      notificationsEnabled: true,
      liveRefreshEnabled: true,
      favouriteTeamId: null,
    });
    expect(response.body.user.passwordHash).toBeUndefined();
    expect(JSON.stringify(response.body)).not.toContain('passwordHash');
  });
});

describe('auth — refresh rotation, reuse detection and logout', () => {
  it('rotates refresh tokens and revokes the whole family when a used token is replayed', async () => {
    const session = await loginAs(TEST_FAN.email, TEST_FAN.password);
    const original = session.refreshToken;

    const rotated = await request(app).post('/api/auth/refresh').send({ refreshToken: original });
    expect(rotated.status).toBe(200);
    expect(typeof rotated.body.token).toBe('string');
    expect(rotated.body.refreshToken).toBeTruthy();
    expect(rotated.body.refreshToken).not.toBe(original);

    const stored = await prisma.refreshSession.findUniqueOrThrow({
      where: { tokenHash: require('node:crypto').createHash('sha256').update(original).digest('hex') },
    });
    expect(stored.revokedAt).not.toBeNull();
    expect(stored.replacedByTokenHash).toBeTruthy();

    // Replaying the rotated token is rejected and revokes the replacement too.
    const replay = await request(app).post('/api/auth/refresh').send({ refreshToken: original });
    expect(replay.status).toBe(401);
    expect(replay.body.error.code).toBe('REFRESH_TOKEN_REUSED');

    const afterReplay = await request(app).post('/api/auth/refresh').send({ refreshToken: rotated.body.refreshToken });
    expect(afterReplay.status).toBe(401);
    expect(afterReplay.body.error.code).toBe('REFRESH_TOKEN_REUSED');
  });

  it('rejects unknown and missing refresh tokens', async () => {
    const unknown = await request(app).post('/api/auth/refresh').send({ refreshToken: 'unknown-refresh-token-value' });
    expect(unknown.status).toBe(401);
    expect(unknown.body.error.code).toBe('INVALID_REFRESH_TOKEN');

    const missing = await request(app).post('/api/auth/refresh').send({});
    expect(missing.status).toBe(401);
    expect(missing.body.error.code).toBe('REFRESH_TOKEN_MISSING');
  });

  it('supports the httpOnly cookie flow and rejects cross-origin cookie refreshes', async () => {
    const agent = request.agent(app);
    const login = await agent.post('/api/auth/login').send({ email: TEST_FAN.email, password: TEST_FAN.password });
    expect(login.status).toBe(200);

    const refreshed = await agent.post('/api/auth/refresh').send({});
    expect(refreshed.status).toBe(200);
    expect(typeof refreshed.body.token).toBe('string');

    // A cookie-based refresh from an untrusted origin is rejected (CSRF defence in depth).
    const evilOrigin = await agent.post('/api/auth/refresh').set('Origin', 'http://evil.example').send({});
    expect(evilOrigin.status).toBe(403);
    expect(evilOrigin.body.error.code).toBe('CSRF_REJECTED');
  });

  it('logs out by revoking the presented refresh token', async () => {
    const session = await loginAs(TEST_FAN.email, TEST_FAN.password);
    const logout = await request(app).post('/api/auth/logout').send({ refreshToken: session.refreshToken });
    expect(logout.status).toBe(200);
    expect(logout.body).toEqual({ success: true });

    const stored = await prisma.refreshSession.findFirstOrThrow({
      where: { userId: fixtures.users.fan.id },
    });
    expect(stored.revokedAt).not.toBeNull();

    const refresh = await request(app).post('/api/auth/refresh').send({ refreshToken: session.refreshToken });
    expect(refresh.status).toBe(401);
  });
});

describe('auth — change password', () => {
  it('verifies the current password, rotates sessions and accepts only the new password', async () => {
    const signup = await request(app).post('/api/auth/signup').send({
      email: 'password.change@example.test',
      password: 'OldPassw0rd',
      name: 'Password Changer',
    });
    expect(signup.status).toBe(201);
    const firstToken = signup.body.token as string;
    const firstRefresh = signup.body.refreshToken as string;

    const wrongCurrent = await request(app)
      .post('/api/auth/change-password')
      .set(bearer(firstToken))
      .send({ currentPassword: 'NotMyPassword1', newPassword: 'NewPassw0rd' });
    expect(wrongCurrent.status).toBe(400);
    expect(wrongCurrent.body.error.code).toBe('INVALID_CURRENT_PASSWORD');

    const samePassword = await request(app)
      .post('/api/auth/change-password')
      .set(bearer(firstToken))
      .send({ currentPassword: 'OldPassw0rd', newPassword: 'OldPassw0rd' });
    expect(samePassword.status).toBe(400);
    expect(samePassword.body.error.code).toBe('PASSWORD_UNCHANGED');

    const changed = await request(app)
      .post('/api/auth/change-password')
      .set(bearer(firstToken))
      .send({ currentPassword: 'OldPassw0rd', newPassword: 'NewPassw0rd' });
    expect(changed.status).toBe(200);
    expect(changed.body.success).toBe(true);
    expect(typeof changed.body.token).toBe('string');

    // Every session from before the change is revoked.
    const oldRefresh = await request(app).post('/api/auth/refresh').send({ refreshToken: firstRefresh });
    expect(oldRefresh.status).toBe(401);

    const oldPassword = await request(app)
      .post('/api/auth/login')
      .send({ email: 'password.change@example.test', password: 'OldPassw0rd' });
    expect(oldPassword.status).toBe(401);

    const newPassword = await request(app)
      .post('/api/auth/login')
      .send({ email: 'password.change@example.test', password: 'NewPassw0rd' });
    expect(newPassword.status).toBe(200);
    expect(newPassword.body.user.email).toBe('password.change@example.test');

    const changedRefresh = await request(app)
      .post('/api/auth/refresh')
      .send({ refreshToken: changed.body.refreshToken });
    expect(changedRefresh.status).toBe(200);
  });

  it('requires authentication', async () => {
    const response = await request(app)
      .post('/api/auth/change-password')
      .send({ currentPassword: 'OldPassw0rd', newPassword: 'NewPassw0rd' });
    expect(response.status).toBe(401);
  });
});

describe('users — profile and preferences', () => {
  it('updates the profile and validates uniqueness', async () => {
    const session = await loginAs(TEST_FAN.email, TEST_FAN.password);

    const updated = await request(app).patch('/api/users/me').set(bearer(session.token)).send({ name: 'Renamed Fan' });
    expect(updated.status).toBe(200);
    expect(updated.body.user.name).toBe('Renamed Fan');
    expect(updated.body.user.preferences).toBeTruthy();

    const me = await request(app).get('/api/auth/me').set(bearer(session.token));
    expect(me.body.user.name).toBe('Renamed Fan');

    const empty = await request(app).patch('/api/users/me').set(bearer(session.token)).send({});
    expect(empty.status).toBe(422);

    const takenEmail = await request(app)
      .patch('/api/users/me')
      .set(bearer(session.token))
      .send({ email: TEST_ADMIN.email });
    expect(takenEmail.status).toBe(409);
    expect(takenEmail.body.error.code).toBe('EMAIL_TAKEN');

    const unauthorised = await request(app).patch('/api/users/me').send({ name: 'Anonymous' });
    expect(unauthorised.status).toBe(401);
  });

  it('persists preferences and validates inputs', async () => {
    const session = await loginAs(TEST_FAN.email, TEST_FAN.password);

    const saved = await request(app).patch('/api/users/me/preferences').set(bearer(session.token)).send({
      theme: 'dark',
      notificationsEnabled: false,
      liveRefreshEnabled: false,
      favouriteTeamId: fixtures.teams.home.id,
    });
    expect(saved.status).toBe(200);
    expect(saved.body.preferences).toEqual({
      theme: 'dark',
      notificationsEnabled: false,
      liveRefreshEnabled: false,
      favouriteTeamId: fixtures.teams.home.id,
    });

    const me = await request(app).get('/api/auth/me').set(bearer(session.token));
    expect(me.body.user.preferences).toEqual(saved.body.preferences);

    const unknownTeam = await request(app)
      .patch('/api/users/me/preferences')
      .set(bearer(session.token))
      .send({ favouriteTeamId: 'team-does-not-exist' });
    expect(unknownTeam.status).toBe(404);
    expect(unknownTeam.body.error.code).toBe('TEAM_NOT_FOUND');

    const invalidTheme = await request(app)
      .patch('/api/users/me/preferences')
      .set(bearer(session.token))
      .send({ theme: 'neon' });
    expect(invalidTheme.status).toBe(422);

    const extraField = await request(app)
      .patch('/api/users/me/preferences')
      .set(bearer(session.token))
      .send({ theme: 'light', isAdmin: true });
    expect(extraField.status).toBe(422);

    const cleared = await request(app)
      .patch('/api/users/me/preferences')
      .set(bearer(session.token))
      .send({ favouriteTeamId: null });
    expect(cleared.status).toBe(200);
    expect(cleared.body.preferences.favouriteTeamId).toBeNull();
  });
});

describe('authorisation — admin routes', () => {
  it('rejects anonymous requests with 401 and fan accounts with 403', async () => {
    const anonymous = await request(app).get('/api/admin/dashboard');
    expect(anonymous.status).toBe(401);
    expect(anonymous.body.error.code).toBe('UNAUTHORIZED');

    const fan = await loginAs(TEST_FAN.email, TEST_FAN.password);

    const dashboard = await request(app).get('/api/admin/dashboard').set(bearer(fan.token));
    expect(dashboard.status).toBe(403);
    expect(dashboard.body.error.code).toBe('FORBIDDEN');

    const adminTeams = await request(app).get('/api/admin/teams').set(bearer(fan.token));
    expect(adminTeams.status).toBe(403);

    const auditLogs = await request(app).get('/api/admin/audit-logs').set(bearer(fan.token));
    expect(auditLogs.status).toBe(403);

    const simulatorPause = await request(app).post('/api/admin/simulator/pause').set(bearer(fan.token)).send({});
    expect(simulatorPause.status).toBe(403);

    // A fan cannot turn their own role into admin through any profile or signup payload.
    const escalate = await request(app).patch('/api/users/me').set(bearer(fan.token)).send({ role: 'admin' });
    expect(escalate.status).toBe(422);
    const stored = await prisma.user.findUniqueOrThrow({ where: { id: fixtures.users.fan.id } });
    expect(stored.role).toBe('fan');
  });

  it('allows administrators to access the dashboard, audit logs, teams and simulator controls', async () => {
    const admin = await loginAs(TEST_ADMIN.email, TEST_ADMIN.password);

    const dashboard = await request(app).get('/api/admin/dashboard').set(bearer(admin.token));
    expect(dashboard.status).toBe(200);
    expect(dashboard.body.users.total).toBe(2);
    expect(dashboard.body.users.admins).toBe(1);
    expect(dashboard.body.teams).toBe(4);
    expect(dashboard.body.matches.total).toBe(3);
    expect(dashboard.body.simulator).toBeTruthy();

    const auditLogs = await request(app).get('/api/admin/audit-logs?page=1&limit=10').set(bearer(admin.token));
    expect(auditLogs.status).toBe(200);
    expect(Array.isArray(auditLogs.body.logs)).toBe(true);
    expect(auditLogs.body.page).toBe(1);
    expect(auditLogs.body.limit).toBe(10);

    const system = await request(app).get('/api/admin/system/health').set(bearer(admin.token));
    expect(system.status).toBe(200);
    expect(system.body.database.ok).toBe(true);

    // Pausing is allowed in tests (ALLOW_SIMULATOR_PAUSE=true, NODE_ENV=test) and audited.
    const pause = await request(app)
      .post('/api/admin/simulator/pause')
      .set(bearer(admin.token))
      .send({ reason: 'integration test' });
    expect(pause.status).toBe(200);
    expect(pause.body).toBeTruthy();
    const resumed = await request(app).post('/api/admin/simulator/start').set(bearer(admin.token)).send({});
    expect(resumed.status).toBe(200);

    const pauseAudit = await prisma.auditLog.findFirst({ where: { action: 'simulator.pause' } });
    expect(pauseAudit).not.toBeNull();
    expect(pauseAudit!.actorId).toBe(fixtures.users.admin.id);
  });
});
