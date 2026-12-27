/* eslint-disable @typescript-eslint/no-require-imports */
const WebSocket = require('../../apps/api/node_modules/ws');
const base = process.env.BASE_URL || 'http://127.0.0.1:4000';
const url = (process.env.WS_URL || base.replace(/^http/, 'ws')) + '/ws?matchId=demo&since=';
const n = Number(process.argv[2] || 50);
const duration = Number(process.argv[3] || 15000);
const sleep = ms => new Promise(resolve => setTimeout(resolve, ms));
async function get(path = '') {
  const res = await fetch(base + '/api/matches/demo' + path, {signal: AbortSignal.timeout(15000)});
  if (!res.ok) throw Error('HTTP ' + res.status);
  return res.json();
}
const sockets = [];
function connect(since) {
  return new Promise((resolve, reject) => {
    const ws = new WebSocket(url + since);
    sockets.push(ws);
    const timer = setTimeout(() => reject(Error('sync timeout')), 20000);
    const c = {ws, times:new Map(), last:since, duplicates:0, order:0};
    ws.on('error', reject);
    ws.on('close', () => {clearTimeout(timer); reject(Error('closed before sync'));});
    ws.on('message', raw => {
      const m = JSON.parse(raw.toString());
      if (m.type === 'synced') {
        clearTimeout(timer);
        if (m.lastSeq !== c.last) reject(Error('invalid sync cursor'));
        resolve(c);
      }
      if (m.type !== 'ball') return;
      if (c.times.has(m.seq)) c.duplicates++;
      if (m.seq !== c.last + 1) c.order++;
      c.last = m.seq;
      c.times.set(m.seq, Date.now());
    });
  });
}
async function run() {
  if (!Number.isSafeInteger(n) || n < 1 || !(duration > 0)) throw Error('invalid parameters');
  const start = (await get()).lastSeq;
  if (!Number.isSafeInteger(start)) throw Error('missing cursor');
  const clients = await Promise.all(Array.from({length:n}, () => connect(start)));
  const low = (await get()).lastSeq;
  await sleep(duration);
  const high = (await get()).lastSeq;
  if (!(high > low)) throw Error('no live deliveries');
  const {balls} = await get('/balls?since=' + low);
  const rows = balls.filter(b => b.seq <= high);
  if (rows.length !== high-low || rows.some((b,i) => b.seq !== low+i+1)) throw Error('history gap');
  await sleep(1000);
  const latency = [], cadence = [];
  let missing = 0, globalMissed = 0, previous;
  for (const b of rows) {
    const time = Date.parse(b.timestamp);
    if (!Number.isFinite(time)) throw Error('missing stored timestamp');
    if (previous) cadence.push(time-previous);
    previous = time;
    let hits = 0;
    for (const c of clients) {
      if (!c.times.has(b.seq)) {missing++; continue;}
      hits++;
      latency.push(c.times.get(b.seq)-time);
    }
    if (!hits) globalMissed++;
  }
  latency.sort((a,b) => a-b);
  const percentile = p => latency[Math.ceil(p*latency.length)-1];
  const connected = clients.filter(c => c.ws.readyState === WebSocket.OPEN).length;
  clients[0].ws.terminate();
  const replay = await connect(low);
  const replayed = rows.filter(b => replay.times.has(b.seq)).length;
  const sum = key => [...clients,replay].reduce((s,c) => s+c[key],0);
  const duplicates = sum('duplicates'), order = sum('order');
  console.log(JSON.stringify({connected,synced:clients.length,low,high,expected:n*rows.length,actual:latency.length,
    missing,globalMissed,duplicates,order,replayed,storedTimestampToReceiptMs:{
      avg:latency.reduce((s,v)=>s+v,0)/latency.length,p95:percentile(.95),p99:percentile(.99),max:latency.at(-1)},
    maxCadenceMs:cadence.length ? Math.max(...cadence) : null}));
  if (connected !== n || missing || duplicates || order || replayed !== rows.length ||
      latency[0]<0 || latency.at(-1)>=1000 || cadence.some(v=>v>3000)) throw Error('acceptance failed');
}
run().catch(e => {console.error(e); process.exitCode=1;}).finally(()=>sockets.forEach(ws=>ws.terminate()));
