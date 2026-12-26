import { beforeAll, beforeEach, describe, expect, it } from 'vitest';
import request from 'supertest';
import type { Express } from 'express';
import { createApp } from '../../apps/api/dist/app.js';
import {
  disconnectTestDatabase,
  resetDatabase,
  seedBaseFixtures,
  TEST_ADMIN,
  TEST_FAN,
} from '../helpers/fixtures';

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

function bearer(token: string): { Authorization: string } {
  return { Authorization: `Bearer ${token}` };
}

async function loginAs(email: string, password: string): Promise<{ token: string; user: { id: string } }> {
  const response = await request(app).post('/api/auth/login').send({ email, password });
  expect(response.status).toBe(200);
  return response.body as { token: string; user: { id: string } };
}

describe('Phase 2/3 chat moderation', () => {
  it('rejects unauthenticated chat with 401', async () => {
    const res = await request(app).post('/api/matches/demo/chat').send({ text: 'hello' });
    expect(res.status).toBe(401);
  });

  it('accepts a normal message and rejects abuse with 422', async () => {
    const fan = await loginAs(TEST_FAN.email, TEST_FAN.password);
    const ok = await request(app).post('/api/matches/demo/chat').set(bearer(fan.token)).send({ text: 'What a shot!' });
    expect(ok.status).toBe(201);
    expect(ok.body).toMatchObject({ type: 'chat', matchId: 'demo', text: 'What a shot!' });

    const bad = await request(app).post('/api/matches/demo/chat').set(bearer(fan.token)).send({ text: 'you are an idiot' });
    expect(bad.status).toBe(422);
  });

  it('enforces the 5 messages per 10 seconds rate limit with 429', async () => {
    const fan = await loginAs(TEST_FAN.email, TEST_FAN.password);
    for (let i = 0; i < 5; i += 1) {
      const res = await request(app).post('/api/matches/demo/chat').set(bearer(fan.token)).send({ text: `message ${i}` });
      expect(res.status).toBe(201);
    }
    const limited = await request(app).post('/api/matches/demo/chat').set(bearer(fan.token)).send({ text: 'one too many' });
    expect(limited.status).toBe(429);
  });

  it('allows an admin to mute and unmute a fan, and enforces the mute', async () => {
    const fan = await loginAs(TEST_FAN.email, TEST_FAN.password);
    const admin = await loginAs(TEST_ADMIN.email, TEST_ADMIN.password);
    const mute = await request(app)
      .post(`/api/matches/demo/chat/users/${fan.user.id}/mute`)
      .set(bearer(admin.token))
      .send({ minutes: 5, reason: 'spam' });
    expect(mute.status).toBe(201);

    const blocked = await request(app).post('/api/matches/demo/chat').set(bearer(fan.token)).send({ text: 'still here' });
    expect(blocked.status).toBe(403);
    expect(blocked.body.error.code).toBe('USER_MUTED');

    const unmute = await request(app)
      .post(`/api/matches/demo/chat/users/${fan.user.id}/unmute`)
      .set(bearer(admin.token))
      .send({});
    expect(unmute.status).toBe(200);
    expect(unmute.body.removed).toBeGreaterThanOrEqual(1);
  });

  it('rejects non-admin moderation actions with 403', async () => {
    const fan = await loginAs(TEST_FAN.email, TEST_FAN.password);
    const res = await request(app)
      .post(`/api/matches/demo/chat/users/${fan.user.id}/suspend`)
      .set(bearer(fan.token))
      .send({ minutes: 5 });
    expect(res.status).toBe(403);
  });
});

describe('Phase 3 analytics and admin endpoints', () => {
  it('returns a public VAPID key', async () => {
    const res = await request(app).get('/api/push/vapid-public-key');
    expect(res.status).toBe(200);
    expect(typeof res.body.publicKey).toBe('string');
    expect(res.body.publicKey.length).toBeGreaterThan(10);
  });

  it('returns 401 for anonymous admin AI metrics and 403 for a fan', async () => {
    const anon = await request(app).get('/api/admin/ai/metrics');
    expect(anon.status).toBe(401);
    const fan = await loginAs(TEST_FAN.email, TEST_FAN.password);
    const forbidden = await request(app).get('/api/admin/ai/metrics').set(bearer(fan.token));
    expect(forbidden.status).toBe(403);
  });

  it('returns AI metrics and WebSocket metrics for an admin', async () => {
    const admin = await loginAs(TEST_ADMIN.email, TEST_ADMIN.password);
    const ai = await request(app).get('/api/admin/ai/metrics').set(bearer(admin.token));
    expect(ai.status).toBe(200);
    expect(ai.body).toHaveProperty('provider');
    expect(ai.body).toHaveProperty('queues');
    const ws = await request(app).get('/api/admin/ws/metrics').set(bearer(admin.token));
    expect(ws.status).toBe(200);
    expect(ws.body).toHaveProperty('totalConnections');
  });

  it('returns 404 for win probability of an unknown match', async () => {
    const res = await request(app).get('/api/matches/does-not-exist/win-probability');
    expect(res.status).toBe(404);
  });
});
