import { beforeAll, beforeEach, describe, expect, it } from 'vitest';
import request from 'supertest';
import type { Express } from 'express';
import { createApp } from '../../apps/api/dist/app.js';
import { prisma } from '../../packages/database/src/index';
import { disconnectTestDatabase, resetDatabase, seedBaseFixtures, TEST_ADMIN, TEST_FAN } from '../helpers/fixtures';

/**
 * Phase 1 evaluator contracts. These assertions are intentionally written
 * against the exact envelope an external evaluator expects:
 *   GET  /api/health                      -> { status: "ok" }
 *   POST /api/auth/signup | /auth/login   -> { token, user: { id, email, name, role } }
 *   GET  /api/matches
 *   GET  /api/matches/:id/balls?since=N   -> { balls: [...] } (seq > N, ascending)
 *   POST /api/matches/:id/simulate        -> admin only
 */

let app: Express;

beforeAll(() => {
  app = createApp();
});

beforeEach(async () => {
  await resetDatabase();
  await seedBaseFixtures();
});

process.on('beforeExit', () => {
  void disconnectTestDatabase();
});

async function tokenFor(email: string, password: string): Promise<string> {
  const response = await request(app).post('/api/auth/login').send({ email, password });
  expect(response.status).toBe(200);
  return response.body.token as string;
}

describe('contract: GET /api/health', () => {
  it('returns exactly { status: "ok" }', async () => {
    const response = await request(app).get('/api/health');
    expect(response.status).toBe(200);
    expect(response.body).toEqual({ status: 'ok' });
  });
});

describe('contract: POST /api/auth/signup and /api/auth/login', () => {
  it('signup returns { token, user: { id, email, name, role } }', async () => {
    const response = await request(app).post('/api/auth/signup').send({
      email: 'contract.signup@example.test',
      password: 'Contract123!',
      name: 'Contract Signup',
    });
    expect(response.status).toBe(201);
    expect(typeof response.body.token).toBe('string');
    expect(response.body.token.length).toBeGreaterThan(20);
    expect(response.body.user).toBeTruthy();
    expect(typeof response.body.user.id).toBe('string');
    expect(response.body.user.email).toBe('contract.signup@example.test');
    expect(response.body.user.name).toBe('Contract Signup');
    expect(response.body.user.role).toBe('fan');
  });

  it('login returns { token, user: { id, email, name, role } }', async () => {
    const response = await request(app).post('/api/auth/login').send({
      email: TEST_ADMIN.email,
      password: TEST_ADMIN.password,
    });
    expect(response.status).toBe(200);
    expect(typeof response.body.token).toBe('string');
    expect(response.body.user).toMatchObject({
      id: expect.any(String),
      email: TEST_ADMIN.email,
      name: TEST_ADMIN.name,
      role: 'admin',
    });
    const fanResponse = await request(app).post('/api/auth/login').send({
      email: TEST_FAN.email,
      password: TEST_FAN.password,
    });
    expect(fanResponse.status).toBe(200);
    expect(fanResponse.body.user).toMatchObject({
      id: expect.any(String),
      email: TEST_FAN.email,
      name: TEST_FAN.name,
      role: 'fan',
    });
  });
});

describe('contract: GET /api/matches', () => {
  it('lists matches including the always-live demo match', async () => {
    const response = await request(app).get('/api/matches');
    expect(response.status).toBe(200);
    expect(Array.isArray(response.body.matches)).toBe(true);
    expect(typeof response.body.total).toBe('number');
    expect(response.body.total).toBe(response.body.matches.length);
    const demo = response.body.matches.find((match: { id: string }) => match.id === 'demo');
    expect(demo).toBeTruthy();
    expect(demo.isSimulated).toBe(true);
    expect(demo.homeTeam).toBeTruthy();
    expect(demo.awayTeam).toBeTruthy();
    expect(['upcoming', 'live', 'innings_break', 'completed']).toContain(demo.status);
  });

  it('supports the status filter and returns 200 for an empty result', async () => {
    const live = await request(app).get('/api/matches?status=live');
    expect(live.status).toBe(200);
    expect(Array.isArray(live.body.matches)).toBe(true);

    const completed = await request(app).get('/api/matches?status=completed');
    expect(completed.status).toBe(200);
    expect(completed.body.matches).toEqual([]);
  });
});

describe('contract: GET /api/matches/:id/balls?since=<seq>', () => {
  it('returns { balls: [] } before any delivery', async () => {
    const response = await request(app).get('/api/matches/demo/balls?since=0');
    expect(response.status).toBe(200);
    expect(response.body).toEqual({ balls: [] });
  });

  it('returns every delivery with seq > since in ascending order, across repeated reads', async () => {
    const adminToken = await tokenFor(TEST_ADMIN.email, TEST_ADMIN.password);
    for (let index = 0; index < 4; index += 1) {
      const simulate = await request(app)
        .post('/api/matches/demo/simulate')
        .set('Authorization', `Bearer ${adminToken}`)
        .send({});
      expect(simulate.status).toBe(200);
    }

    const all = await request(app).get('/api/matches/demo/balls?since=0');
    expect(all.status).toBe(200);
    expect(Array.isArray(all.body.balls)).toBe(true);
    expect(all.body.balls).toHaveLength(4);
    expect(all.body.balls.map((ball: { seq: number }) => ball.seq)).toEqual([1, 2, 3, 4]);
    for (let index = 1; index < all.body.balls.length; index += 1) {
      expect(all.body.balls[index].seq).toBeGreaterThan(all.body.balls[index - 1].seq);
    }

    const sinceTwo = await request(app).get('/api/matches/demo/balls?since=2');
    expect(sinceTwo.status).toBe(200);
    expect(sinceTwo.body.balls.map((ball: { seq: number }) => ball.seq)).toEqual([3, 4]);

    const sinceFour = await request(app).get('/api/matches/demo/balls?since=4');
    expect(sinceFour.status).toBe(200);
    expect(sinceFour.body).toEqual({ balls: [] });

    const withoutSince = await request(app).get('/api/matches/demo/balls');
    expect(withoutSince.status).toBe(200);
    expect(withoutSince.body.balls).toHaveLength(4);

    // Ball shape sanity for a window consumer.
    const ball = sinceTwo.body.balls[0];
    expect(ball).toMatchObject({
      seq: 3,
      innings: 1,
      over: expect.any(Number),
      ballInOver: expect.any(Number),
      legalBall: expect.any(Boolean),
      eventType: expect.any(String),
      score: { runs: expect.any(Number), wickets: expect.any(Number), overs: expect.any(String) },
      timestamp: expect.any(String),
    });
  });

  it('validates the since parameter', async () => {
    for (const invalid of ['abc', '-1', '1.5', '12345678901', ' ']) {
      const response = await request(app).get(`/api/matches/demo/balls?since=${encodeURIComponent(invalid)}`);
      expect(response.status, `since=${invalid}`).toBe(422);
    }
  });

  it('returns 404 for an unknown match', async () => {
    const response = await request(app).get('/api/matches/does-not-exist/balls?since=0');
    expect(response.status).toBe(404);
    expect(response.body.error.code).toBe('MATCH_NOT_FOUND');
  });
});

describe('contract: POST /api/matches/:id/simulate (admin only)', () => {
  it('rejects anonymous callers with 401 and fan accounts with 403 without creating a delivery', async () => {
    const anonymous = await request(app).post('/api/matches/demo/simulate').send({});
    expect(anonymous.status).toBe(401);

    const fanToken = await tokenFor(TEST_FAN.email, TEST_FAN.password);
    const fan = await request(app)
      .post('/api/matches/demo/simulate')
      .set('Authorization', `Bearer ${fanToken}`)
      .send({});
    expect(fan.status).toBe(403);
    expect(fan.body.error.code).toBe('FORBIDDEN');

    expect(await prisma.ball.count()).toBe(0);
    const match = await prisma.match.findUniqueOrThrow({ where: { publicId: 'demo' } });
    expect(match.lastSeq).toBe(0);
  });

  it('lets an administrator simulate a delivery that appears immediately in the replay feed', async () => {
    const adminToken = await tokenFor(TEST_ADMIN.email, TEST_ADMIN.password);
    const simulate = await request(app)
      .post('/api/matches/demo/simulate')
      .set('Authorization', `Bearer ${adminToken}`)
      .send({});
    expect(simulate.status).toBe(200);
    expect(simulate.body.seq).toBe(1);
    expect(simulate.body.cycleStarted).toBe(true);
    expect(simulate.body.matchId).toBe('demo');
    expect(simulate.body.ball.seq).toBe(1);
    expect(simulate.body.idempotent).toBe(false);

    const balls = await request(app).get('/api/matches/demo/balls?since=0');
    expect(balls.status).toBe(200);
    expect(balls.body.balls).toHaveLength(1);
    expect(balls.body.balls[0].seq).toBe(1);
    expect(balls.body.balls[0].id).toBe(simulate.body.ball.id);

    const match = await request(app).get('/api/matches/demo');
    expect(match.status).toBe(200);
    expect(match.body.id).toBe('demo');
    expect(match.body.status).toBe('live');
    expect(match.body.lastSeq).toBe(1);
  });

  it('is idempotent for repeated admin calls with the same Idempotency-Key', async () => {
    const adminToken = await tokenFor(TEST_ADMIN.email, TEST_ADMIN.password);
    const key = 'contract-idem-key-0001';

    const first = await request(app)
      .post('/api/matches/demo/simulate')
      .set('Authorization', `Bearer ${adminToken}`)
      .set('Idempotency-Key', key)
      .send({});
    expect(first.status).toBe(200);
    expect(first.body.seq).toBe(1);
    expect(first.body.idempotent).toBe(false);

    const second = await request(app)
      .post('/api/matches/demo/simulate')
      .set('Authorization', `Bearer ${adminToken}`)
      .set('Idempotency-Key', key)
      .send({});
    expect(second.status).toBe(200);
    expect(second.body.seq).toBe(1);
    expect(second.body.idempotent).toBe(true);
    expect(second.body.ball.id).toBe(first.body.ball.id);

    const balls = await request(app).get('/api/matches/demo/balls?since=0');
    expect(balls.body.balls).toHaveLength(1);
  });

  it('returns 404 for an unknown match and 422 for an invalid body', async () => {
    const adminToken = await tokenFor(TEST_ADMIN.email, TEST_ADMIN.password);

    const missing = await request(app)
      .post('/api/matches/nope/simulate')
      .set('Authorization', `Bearer ${adminToken}`)
      .send({});
    expect(missing.status).toBe(404);
    expect(missing.body.error.code).toBe('MATCH_NOT_FOUND');

    const invalid = await request(app)
      .post('/api/matches/demo/simulate')
      .set('Authorization', `Bearer ${adminToken}`)
      .send({ idempotencyKey: 'short' });
    expect(invalid.status).toBe(422);

    const unexpected = await request(app)
      .post('/api/matches/demo/simulate')
      .set('Authorization', `Bearer ${adminToken}`)
      .send({ speed: 'fast' });
    expect(unexpected.status).toBe(422);
  });
});

describe('contract: error envelope', () => {
  it('uses { error: { code, message } } for failures', async () => {
    const notFound = await request(app).get('/api/route-that-does-not-exist');
    expect(notFound.status).toBe(404);
    expect(typeof notFound.body.error.code).toBe('string');
    expect(typeof notFound.body.error.message).toBe('string');

    const unauthorized = await request(app).get('/api/auth/me');
    expect(unauthorized.status).toBe(401);
    expect(typeof unauthorized.body.error.code).toBe('string');
    expect(typeof unauthorized.body.error.message).toBe('string');
  });
});
