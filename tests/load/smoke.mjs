#!/usr/bin/env node
/**
 * Krikbuzz Live — load and delivery-cadence smoke test (Phase 1).
 *
 * Measures against a running API (default http://127.0.0.1:4000):
 *   1. Delivery cadence of the always-live demo match, read through the replay
 *      endpoint (`/api/matches/demo/balls?since=<seq>`), including sequence
 *      continuity (no duplicates, no gaps).
 *   2. Read latency for match list / detail / replay endpoints (sequential and concurrent).
 *   3. Concurrent admin simulate requests (POST /api/matches/demo/simulate) to prove
 *      the sequence stays unique and gap-free under write concurrency.
 *
 * Usage: node tests/load/smoke.mjs
 * Env:   API_URL, LOAD_ADMIN_EMAIL, LOAD_ADMIN_PASSWORD, LOAD_WINDOW_MS, LOAD_CONCURRENCY
 * Exits non-zero when the cadence or latency budgets are exceeded.
 */
import process from 'node:process';

const API_URL = (process.env.API_URL ?? 'http://127.0.0.1:4000').replace(/\/$/, '');
const ADMIN_EMAIL = process.env.LOAD_ADMIN_EMAIL ?? process.env.SEED_ADMIN_EMAIL ?? 'admin@krikbuzz.test';
const ADMIN_PASSWORD = process.env.LOAD_ADMIN_PASSWORD ?? process.env.SEED_ADMIN_PASSWORD ?? 'Admin@12345';
const WINDOW_MS = Number(process.env.LOAD_WINDOW_MS ?? 30_000);
const CONCURRENCY = Number(process.env.LOAD_CONCURRENCY ?? 30);
const TARGET_INTERVAL_MS = Number(process.env.LOAD_TARGET_INTERVAL_MS ?? 2500);
const BUDGET_P95_MS = Number(process.env.LOAD_BUDGET_P95_MS ?? 3000);
const BUDGET_MAX_MS = Number(process.env.LOAD_BUDGET_MAX_MS ?? 4500);
const POLL_MS = 400;

const sleep = (ms) => new Promise((resolve) => setTimeout(resolve, ms));

function percentile(sorted, p) {
  if (sorted.length === 0) return 0;
  const index = Math.min(sorted.length - 1, Math.ceil((p / 100) * sorted.length) - 1);
  return sorted[Math.max(0, index)];
}

function stats(values) {
  if (values.length === 0) return { count: 0, mean: 0, p50: 0, p95: 0, max: 0, min: 0 };
  const sorted = [...values].sort((a, b) => a - b);
  const sum = values.reduce((total, value) => total + value, 0);
  const round = (value) => Math.round(value * 100) / 100;
  return {
    count: values.length,
    mean: round(sum / values.length),
    p50: round(percentile(sorted, 50)),
    p95: round(percentile(sorted, 95)),
    max: round(sorted[sorted.length - 1]),
    min: round(sorted[0]),
  };
}

async function timedFetch(path, options = {}) {
  const started = performance.now();
  const response = await fetch(`${API_URL}${path}`, options);
  const elapsed = performance.now() - started;
  const text = await response.text();
  let body = null;
  try {
    body = text ? JSON.parse(text) : null;
  } catch {
    body = null;
  }
  return { response, elapsed, body };
}

function fail(message) {
  console.error(`FAIL: ${message}`);
  process.exitCode = 1;
}

async function main() {
  console.log(`Krikbuzz Live load smoke test`);
  console.log(`API: ${API_URL}`);
  console.log(`Window: ${WINDOW_MS} ms · concurrency: ${CONCURRENCY}\n`);

  const health = await timedFetch('/api/health');
  if (health.response.status !== 200 || health.body?.status !== 'ok') {
    fail(`health check failed (status ${health.response.status})`);
    return;
  }

  // -------------------------------------------------------------------------
  // 1. Delivery cadence via the replay endpoint (consumer pattern: since=cursor)
  // -------------------------------------------------------------------------
  const initial = await timedFetch('/api/matches/demo/balls?since=0');
  if (initial.response.status !== 200 || !Array.isArray(initial.body?.balls)) {
    fail(`could not read demo replay feed (status ${initial.response.status})`);
    return;
  }

  const initialBalls = initial.body.balls;
  let cursor = initialBalls.length > 0 ? initialBalls[initialBalls.length - 1].seq : 0;
  const observed = [];
  const pollLatencies = [];
  const pollErrors = [];
  const startedAt = Date.now();
  let lastSeq = cursor;

  console.log('1) Delivery cadence (polling /api/matches/demo/balls?since=cursor)');
  while (Date.now() - startedAt < WINDOW_MS) {
    const result = await timedFetch(`/api/matches/demo/balls?since=${cursor}`);
    if (result.response.status !== 200 || !Array.isArray(result.body?.balls)) {
      pollErrors.push(result.response.status);
    } else {
      pollLatencies.push(result.elapsed);
      for (const ball of result.body.balls) {
        if (ball.seq <= cursor) {
          fail(`replay returned seq ${ball.seq} which is not greater than cursor ${cursor}`);
        }
        observed.push(ball);
        lastSeq = ball.seq;
      }
      if (result.body.balls.length > 0) {
        cursor = result.body.balls[result.body.balls.length - 1].seq;
      }
    }
    await sleep(POLL_MS);
  }

  const observedSeq = observed.map((ball) => ball.seq);
  let gaps = 0;
  let duplicates = 0;
  const seen = new Set();
  for (let index = 0; index < observedSeq.length; index += 1) {
    if (seen.has(observedSeq[index])) duplicates += 1;
    seen.add(observedSeq[index]);
    if (index > 0) {
      const delta = observedSeq[index] - observedSeq[index - 1];
      if (delta !== 1) gaps += delta > 1 ? delta - 1 : 0;
    }
  }
  const intervals = [];
  for (let index = 1; index < observed.length; index += 1) {
    const delta = Date.parse(observed[index].timestamp) - Date.parse(observed[index - 1].timestamp);
    if (Number.isFinite(delta)) intervals.push(delta);
  }
  const cadence = stats(intervals);
  const expectedDeliveries = Math.max(1, WINDOW_MS / TARGET_INTERVAL_MS);
  console.log(`   Balls in replay feed at start: ${initialBalls.length}`);
  console.log(
    `   New deliveries observed in ${WINDOW_MS} ms: ${observedSeq.length} (expected about ${Math.round(expectedDeliveries)})`,
  );
  console.log(
    `   Delivery interval (server timestamps): mean ${cadence.mean} ms · p50 ${cadence.p50} ms · p95 ${cadence.p95} ms · max ${cadence.max} ms`,
  );
  console.log(
    `   Cursor advanced from ${initialBalls.length > 0 ? initialBalls[initialBalls.length - 1].seq : 0} to ${lastSeq}`,
  );
  console.log(`   Sequence duplicates: ${duplicates} · gaps: ${gaps} · poll errors: ${pollErrors.length}`);
  console.log(`   Replay poll latency: mean ${stats(pollLatencies).mean} ms · p95 ${stats(pollLatencies).p95} ms\n`);

  if (observedSeq.length >= 3) {
    if (cadence.p95 > BUDGET_P95_MS) fail(`delivery interval p95 ${cadence.p95} ms exceeds ${BUDGET_P95_MS} ms`);
    if (cadence.max > BUDGET_MAX_MS) fail(`delivery interval max ${cadence.max} ms exceeds ${BUDGET_MAX_MS} ms`);
  }
  if (duplicates > 0) fail(`${duplicates} duplicate sequence number(s) observed`);
  if (gaps > 0) fail(`${gaps} missing sequence number(s) observed`);
  if (pollErrors.length > 0) fail(`${pollErrors.length} replay poll error(s)`);
  if (observedSeq.length === 0) fail('no deliveries were observed during the window');

  // -------------------------------------------------------------------------
  // 2. Read latency: sequential and concurrent
  // -------------------------------------------------------------------------
  console.log('2) API read latency');
  const endpoints = [
    '/api/matches?limit=60',
    '/api/matches/demo',
    '/api/matches/demo/scorecard',
    '/api/matches/demo/commentary?limit=50',
    '/api/teams',
  ];
  const sequential = [];
  for (const endpoint of endpoints) {
    const latencies = [];
    for (let index = 0; index < 10; index += 1) {
      const result = await timedFetch(endpoint);
      if (result.response.status !== 200) fail(`${endpoint} returned ${result.response.status}`);
      latencies.push(result.elapsed);
    }
    const summary = stats(latencies);
    sequential.push({ endpoint, ...summary });
    console.log(
      `   ${endpoint.padEnd(42)} mean ${String(summary.mean).padStart(7)} ms · p95 ${String(summary.p95).padStart(7)} ms · max ${String(summary.max).padStart(7)} ms (n=10)`,
    );
  }

  // The replay read models a consumer at the current cursor (recent balls only).
  const recentSince = Math.max(0, lastSeq - 20);
  const concurrentEndpoints = [
    '/api/matches/demo',
    '/api/matches?limit=60',
    `/api/matches/demo/balls?since=${recentSince}`,
    '/api/teams',
  ];
  const runBurst = async (requests) => {
    const burstStarted = performance.now();
    const results = await Promise.all(
      Array.from({ length: requests }, (_, index) =>
        timedFetch(concurrentEndpoints[index % concurrentEndpoints.length]),
      ),
    );
    const wall = performance.now() - burstStarted;
    return {
      summary: stats(results.map((result) => result.elapsed)),
      failures: results.filter((result) => result.response.status !== 200).length,
      wall,
    };
  };

  const standard = await runBurst(CONCURRENCY * concurrentEndpoints.length);
  console.log(
    `   ${CONCURRENCY * concurrentEndpoints.length} concurrent reads across ${concurrentEndpoints.length} endpoints: ` +
      `wall ${Math.round(standard.wall)} ms · mean ${standard.summary.mean} ms · p50 ${standard.summary.p50} ms · p95 ${standard.summary.p95} ms · max ${standard.summary.max} ms · failures ${standard.failures}`,
  );
  if (standard.failures > 0) fail(`${standard.failures} concurrent read request(s) failed`);
  if (standard.summary.p95 > 1500) fail(`concurrent read p95 ${standard.summary.p95} ms exceeds 1500 ms`);

  // Stress burst: 4x the standard concurrency, reported for capacity planning (budget p95 <= 4000 ms).
  const stress = await runBurst(CONCURRENCY * concurrentEndpoints.length * 4);
  const stressThroughput = Math.round((CONCURRENCY * concurrentEndpoints.length * 4) / (stress.wall / 1000));
  console.log(
    `   Stress burst ${CONCURRENCY * concurrentEndpoints.length * 4} concurrent reads: ` +
      `wall ${Math.round(stress.wall)} ms · mean ${stress.summary.mean} ms · p50 ${stress.summary.p50} ms · p95 ${stress.summary.p95} ms · max ${stress.summary.max} ms · failures ${stress.failures} · about ${stressThroughput} req/s\n`,
  );
  if (stress.failures > 0) fail(`${stress.failures} stress read request(s) failed`);
  if (stress.summary.p95 > 4000) fail(`stress read p95 ${stress.summary.p95} ms exceeds 4000 ms`);

  // -------------------------------------------------------------------------
  // 3. Concurrent admin simulation writes (sequence uniqueness under contention)
  // -------------------------------------------------------------------------
  console.log('3) Concurrent simulation writes (admin simulate)');
  const login = await timedFetch('/api/auth/login', {
    method: 'POST',
    headers: { 'Content-Type': 'application/json' },
    body: JSON.stringify({ email: ADMIN_EMAIL, password: ADMIN_PASSWORD }),
  });
  if (login.response.status !== 200 || !login.body?.token) {
    console.log(
      `   Skipped: admin login failed (status ${login.response.status}). Set LOAD_ADMIN_EMAIL / LOAD_ADMIN_PASSWORD.`,
    );
  } else {
    const token = login.body.token;
    const before = await timedFetch('/api/matches/demo');
    const lastSeqBefore = before.body?.lastSeq ?? 0;
    const writeCount = Math.max(6, Math.min(12, CONCURRENCY));
    const writeStarted = performance.now();
    const writes = await Promise.all(
      Array.from({ length: writeCount }, (_, index) =>
        timedFetch('/api/matches/demo/simulate', {
          method: 'POST',
          headers: {
            'Content-Type': 'application/json',
            Authorization: `Bearer ${token}`,
            'Idempotency-Key': `load-smoke-${Date.now()}-${index}`,
          },
          body: '{}',
        }),
      ),
    );
    const writeWall = performance.now() - writeStarted;
    const failures = writes.filter((result) => result.response.status !== 200);
    const seqs = writes.filter((result) => result.response.status === 200).map((result) => result.body.seq);
    const unique = new Set(seqs);
    const sorted = [...seqs].sort((a, b) => a - b);
    const contiguous = sorted.every((value, index) => index === 0 || value === sorted[index - 1] + 1);
    const after = await timedFetch('/api/matches/demo');
    console.log(
      `   ${writeCount} concurrent POST /simulate: wall ${Math.round(writeWall)} ms · failures ${failures.length}`,
    );
    console.log(
      `   Assigned sequences: [${sorted.join(', ')}] · unique ${unique.size}/${seqs.length} · contiguous ${contiguous}`,
    );
    console.log(`   Match lastSeq: ${lastSeqBefore} -> ${after.body?.lastSeq}`);
    if (failures.length > 0) fail(`${failures.length} concurrent simulate request(s) failed`);
    if (unique.size !== seqs.length) fail('concurrent simulate requests returned duplicate sequence numbers');
    if (!contiguous) fail('concurrent simulate requests left gaps in the sequence');
    if (sorted[0] !== lastSeqBefore + 1)
      fail(`first assigned sequence ${sorted[0]} does not continue from ${lastSeqBefore}`);
    if (after.body?.lastSeq !== sorted[sorted.length - 1])
      fail('match lastSeq does not equal the highest assigned sequence');
  }
  console.log('');
  console.log(process.exitCode ? 'Load smoke test finished with failures.' : 'Load smoke test passed.');
}

main().catch((error) => {
  console.error('Load smoke test crashed:', error);
  process.exitCode = 1;
});
