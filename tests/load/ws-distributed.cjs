/* eslint-disable @typescript-eslint/no-require-imports */
const WebSocket = require('../../apps/api/node_modules/ws');
const http = require('http');
const N = Number(process.argv[2] || 50);
const DURATION_MS = Number(process.argv[3] || 8000);

function getJson(path) {
  return new Promise((resolve, reject) => {
    http.get('http://127.0.0.1:4000' + path, (res) => {
      let d = '';
      res.on('data', (c) => (d += c));
      res.on('end', () => resolve(JSON.parse(d)));
    }).on('error', reject);
  });
}

(async () => {
  const match = await getJson('/api/matches/demo');
  const since = match.lastSeq || match.live?.lastSeq || 0;
  console.log('N', N, 'since', since, 'duration', DURATION_MS);
  const clients = [];
  const latencies = [];
  const globalSeqs = new Map();
  let connected = 0;
  let synced = 0;

  for (let i = 0; i < N; i++) {
    const c = { idx: i, ws: null, seqs: [], synced: false, dup: 0, ooo: 0 };
    clients.push(c);
    const ws = new WebSocket(`ws://127.0.0.1:4000/ws?matchId=demo&since=${since}`);
    c.ws = ws;
    ws.on('open', () => { connected++; });
    ws.on('message', (raw) => {
      const m = JSON.parse(raw.toString());
      if (m.type === 'synced') { c.synced = true; synced++; return; }
      if (m.type !== 'ball' || !m.seq) return;
      latencies.push(Date.now() - (m.sentAt || Date.now()));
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

  const allSeqs = [...globalSeqs.keys()].sort((a, b) => a - b);
  let missing = 0;
  let dup = 0;
  let ooo = 0;
  for (const c of clients) {
    const set = new Set(c.seqs);
    for (const s of allSeqs) if (!set.has(s)) missing++;
    dup += c.dup;
    ooo += c.ooo;
  }
  const coverage = allSeqs.map((s) => globalSeqs.get(s).size);
  const L = latencies.sort((a, b) => a - b);
  const pct = (p) => L[Math.floor(L.length * p)] ?? 0;
  console.log('unique seqs:', allSeqs.length, 'range', allSeqs[0], '-', allSeqs[allSeqs.length - 1]);
  console.log('missing', missing, 'duplicates', dup, 'out-of-order', ooo);
  console.log('coverage min/expected', Math.min(...coverage), N);
  console.log('latency min/avg/p50/p95/p99/max:', L[0], Math.round(L.reduce((a, b) => a + b, 0) / L.length), pct(0.5), pct(0.95), pct(0.99), L[L.length - 1]);
  process.exit(0);
})();
