/* eslint-disable @typescript-eslint/no-require-imports */
const WebSocket = require('../../apps/api/node_modules/ws');
const http = require('http');
const N = Number(process.argv[2] || 50);
const DURATION_MS = Number(process.argv[3] || 8000);
const BASE = process.env.BASE_URL || 'http://127.0.0.1:4000';
const WS_BASE = process.env.WS_URL || BASE.replace(/^http/, 'ws');

function getJson(path) {
  return new Promise((resolve, reject) => {
    http.get(BASE + path, (res) => {
      let d = '';
      res.on('data', (c) => (d += c));
      res.on('end', () => {
        try { resolve(JSON.parse(d)); } catch (e) { reject(e); }
      });
    }).on('error', reject);
  });
}

(async () => {
  const match = await getJson('/api/matches/demo');
  // expected committed sequences from replay API (independent of clients)
  const replay = await getJson('/api/matches/demo/balls?since=0');
  const expectedSeqs = (replay.balls || []).map((b) => b.seq).sort((a, b) => a - b);
  const since = match.lastSeq || match.live?.lastSeq || 0;
  console.log('N', N, 'since', since, 'duration', DURATION_MS, 'expected', expectedSeqs.length);

  const clients = [];
  const latencies = [];
  const globalSeqs = new Map();
  let connected = 0;
  let synced = 0;

  for (let i = 0; i < N; i++) {
    const c = { idx: i, ws: null, seqs: [], synced: false, dup: 0, ooo: 0 };
    clients.push(c);
    const ws = new WebSocket(`${WS_BASE}/ws?matchId=demo&since=${since}`);
    c.ws = ws;
    ws.on('open', () => { connected++; });
    ws.on('message', (raw) => {
      const m = JSON.parse(raw.toString());
      if (m.type === 'synced') { c.synced = true; synced++; return; }
      if (m.type !== 'ball' || !m.seq) return;
      // latency from committed ball event: use sentAt if present, else now
      const sentAt = m.sentAt || Date.now();
      latencies.push(Math.max(0, Date.now() - sentAt));
      if (c.seqs.includes(m.seq)) c.dup++;
      if (c.seqs.length && m.seq <= c.seqs[c.seqs.length - 1]) c.ooo++;
      c.seqs.push(m.seq);
      if (!globalSeqs.has(m.seq)) globalSeqs.set(m.seq, new Set());
      globalSeqs.get(m.seq).add(i);
    });
    ws.on('error', () => {});
  }
  await new Promise((r) => setTimeout(r, 2500));
  console.log('connected', connected, 'synced', synced);
  await new Promise((r) => setTimeout(r, DURATION_MS));
  for (const c of clients) { try { c.ws.close(); } catch {} }

  // newly committed during test: re-fetch expected
  const replayAfter = await getJson('/api/matches/demo/balls?since=0');
  const allExpected = (replayAfter.balls || []).map((b) => b.seq);
  // deliveries tested = those after `since`
  const testedSeqs = allExpected.filter((s) => s > since);

  let missing = 0;
  let dup = 0;
  let ooo = 0;
  for (const c of clients) {
    const set = new Set(c.seqs);
    for (const s of testedSeqs) if (!set.has(s)) missing++;
    dup += c.dup;
    ooo += c.ooo;
  }
  // globally missed deliveries: expected by at least... every client should get all tested; count seqs no client got
  let globalMissed = 0;
  for (const s of testedSeqs) {
    if (!globalSeqs.has(s) || globalSeqs.get(s).size === 0) globalMissed++;
  }
  const coverage = testedSeqs.map((s) => globalSeqs.get(s)?.size ?? 0);
  const L = latencies.slice().sort((a, b) => a - b);
  const pct = (p) => (L.length ? L[Math.floor(L.length * p)] : 0);
  console.log('tested seqs:', testedSeqs.length, 'range', testedSeqs[0], '-', testedSeqs[testedSeqs.length - 1]);
  console.log('missing', missing, 'duplicates', dup, 'out-of-order', ooo, 'globalMissed', globalMissed);
  console.log('coverage min/expected', coverage.length ? Math.min(...coverage) : 0, N);
  console.log('latency min/avg/p50/p95/p99/max:', L[0] ?? 0, L.length ? Math.round(L.reduce((a, b) => a + b, 0) / L.length) : 0, pct(0.5), pct(0.95), pct(0.99), L[L.length - 1] ?? 0);

  let failed = false;
  const reasons = [];
  if (connected !== N) { failed = true; reasons.push(`connected ${connected}/${N}`); }
  if (synced !== N) { failed = true; reasons.push(`synced ${synced}/${N}`); }
  if (testedSeqs.length === 0) { failed = true; reasons.push('no deliveries tested'); }
  if (missing > 0) { failed = true; reasons.push(`missing ${missing}`); }
  if (dup > 0) { failed = true; reasons.push(`duplicates ${dup}`); }
  if (ooo > 0) { failed = true; reasons.push(`out-of-order ${ooo}`); }
  if (globalMissed > 0) { failed = true; reasons.push(`globalMissed ${globalMissed}`); }
  if (coverage.length && Math.min(...coverage) < N) { failed = true; reasons.push(`coverage min ${Math.min(...coverage)} < ${N}`); }
  const maxLatency = L.length ? L[L.length - 1] : 0;
  if (N === 50 && maxLatency > 1000) { failed = true; reasons.push(`max latency ${maxLatency}ms > 1000ms`); }

  if (failed) {
    console.error('FAIL:', reasons.join(', '));
    process.exit(1);
  } else {
    console.log('PASS');
    process.exit(0);
  }
})();
