import { WebSocketServer, WebSocket } from 'ws';
import type { IncomingMessage } from 'http';
import type { Server } from 'http';
import { prisma } from '@krikbuzz/database';
import { logger } from '../logger';
import { env } from '../config/env';
import { redisService } from '../services/redis';

interface WsClient {
  ws: WebSocket;
  matchId: string;
  since: number;
  lastSeq: number;
  pending: Map<number, any>;
  instanceId: string;
  alive: boolean;
  buffer: any[];
  replaying: boolean;
  contiguousSeq: number;
}

const MAX_CONNECTIONS = Number(process.env.WS_MAX_CONNECTIONS || 500);
const MAX_PAYLOAD = 64 * 1024;
const HEARTBEAT_MS = 30_000;
const MAX_BUFFER = 2000;
const MAX_PENDING = 500;

const clientsByMatch = new Map<string, Set<WsClient>>();
let totalConnections = 0;
const instanceId = `api-${process.pid}-${Math.random().toString(36).slice(2, 8)}`;

let wss: WebSocketServer | null = null;
const redisSubscriberClients = new Map<string, any>();
const redisSubscriptionPromises = new Map<string, Promise<void>>();

function send(ws: WebSocket, data: unknown): boolean {
  if (ws.readyState !== WebSocket.OPEN) return false;
  try {
    if (ws.bufferedAmount > 1024 * 1024) return false;
    ws.send(JSON.stringify(data), (err) => { if (err) ws.terminate(); });
    return true;
  } catch {
    return false;
  }
}

async function replayBalls(client: WsClient, highWater: number): Promise<void> {
  const match = await prisma.match.findFirst({ where: { OR: [{ publicId: client.matchId }, { id: client.matchId }] }, select: { id: true } });
  if (!match) return;
  const batchSize = 500;
  let cursor = client.contiguousSeq;
  while (true) {
    const balls = await prisma.ball.findMany({
      where: { matchId: match.id, seq: { gt: cursor, lte: highWater } },
      orderBy: { seq: 'asc' },
      take: batchSize,
    });
    if (balls.length === 0) break;
    for (const b of balls) {
      if (b.seq <= client.contiguousSeq) continue;
      if (b.seq !== client.contiguousSeq + 1) throw new Error('Noncontiguous replay');
      const evt = {
        type: 'ball',
        seq: b.seq,
        matchId: client.matchId,
        cycleId: b.cycleId,
        innings: b.inningsNumber,
        over: b.over,
        ballInOver: b.ballInOver,
        eventType: b.eventType,
        totalRuns: b.totalRuns,
        score: { runs: b.scoreRuns, wickets: b.scoreWickets, overs: b.scoreOvers },
        sentAt: Date.now(),
      };
      const ok = send(client.ws, evt);
      if (!ok) {
        // failed send: do not advance cursor; disconnect so client can replay
        try { client.ws.close(1013, 'slow client'); } catch {}
        return;
      }
      client.contiguousSeq = b.seq;
      client.lastSeq = b.seq;
    }
    cursor = balls[balls.length - 1].seq;
    if (balls.length < batchSize) break;
  }
}

function drainPending(client: WsClient): void {
  let progressed = true;
  while (progressed) {
    progressed = false;
    const next = client.contiguousSeq + 1;
    const evt = client.pending.get(next);
    if (evt) {
      const ok = send(client.ws, evt);
      if (!ok) {
        try { client.ws.close(1013, 'slow client'); } catch {}
        return;
      }
      client.pending.delete(next);
      client.contiguousSeq = next;
      client.lastSeq = next;
      progressed = true;
    }
  }
}

async function handleConnection(ws: WebSocket, req: IncomingMessage): Promise<void> {
  if (totalConnections >= MAX_CONNECTIONS) {
    ws.close(1013, 'Server busy');
    return;
  }
  const url = new URL(req.url || '', `http://${req.headers.host}`);
  const matchId = url.searchParams.get('matchId');
  const sinceRaw = url.searchParams.get('since') || '0';
  if (!matchId || !/^[a-zA-Z0-9_-]{1,64}$/.test(matchId)) {
    ws.close(1008, 'matchId required');
    return;
  }
  const since = Number(sinceRaw);
  if (!Number.isInteger(since) || since < 0) {
    ws.close(1008, 'invalid since');
    return;
  }
  const origin = req.headers.origin;
  if (origin) {
    const allowed = new Set([env.WEB_ORIGIN]);
    if (process.env.NODE_ENV !== 'production') {
      allowed.add('http://localhost:3000');
      allowed.add('http://127.0.0.1:3000');
    }
    if (!allowed.has(origin)) {
      ws.close(1008, 'origin not allowed');
      return;
    }
  }

  totalConnections++;
  const client: WsClient = {
    ws,
    matchId,
    since,
    lastSeq: since,
    contiguousSeq: since,
    pending: new Map(),
    instanceId,
    alive: true,
    buffer: [],
    replaying: true,
  };

  if (!clientsByMatch.has(matchId)) clientsByMatch.set(matchId, new Set());
  clientsByMatch.get(matchId)!.add(client);

  ws.on('pong', () => { client.alive = true; });
  ws.on('message', (raw) => {
    if (raw.toString().length > MAX_PAYLOAD) {
      ws.close(1009, 'payload too large');
      return;
    }
    try {
      const msg = JSON.parse(raw.toString());
      if (msg && msg.type === 'ping') {
        send(ws, { type: 'pong', ts: Date.now() });
      }
    } catch {
      // ignore
    }
  });
  let closed = false;
  const cleanup = () => {
    if (closed) return;
    closed = true;
    totalConnections = Math.max(0, totalConnections - 1);
    clientsByMatch.get(matchId)?.delete(client);
    // clean up redis subscription if no clients
    const set = clientsByMatch.get(matchId);
    if (!set || set.size === 0) {
      clientsByMatch.delete(matchId);
      const sub = redisSubscriberClients.get(matchId);
      if (sub) {
        try { sub.unsubscribe(); } catch {}
        try { sub.disconnect(); } catch {}
        redisSubscriberClients.delete(matchId);
      }
    }
  };
  ws.on('close', cleanup);
  ws.on('error', cleanup);
  // establish subscription before capturing high-water mark
  await ensureRedisSubscription(matchId);

  const match = await prisma.match.findFirst({ where: { OR: [{ publicId: matchId }, { id: matchId }] }, select: { lastSeq: true } });
  if (!match || since > match.lastSeq) return ws.close(1008, 'invalid match or cursor');
  const highWater = match.lastSeq;

  (async () => {
    try {
      await replayBalls(client, highWater);
      if (client.contiguousSeq !== highWater || closed) return ws.close(1013, 'retry replay');
      // flush buffered live events
      const buffered = client.buffer.splice(0);
      // separate ball vs non-ball
      const ballEvents = buffered.filter((e) => e && e.type === 'ball' && typeof e.seq === 'number');
      const otherEvents = buffered.filter((e) => !(e && e.type === 'ball' && typeof e.seq === 'number'));
      // sort + dedup balls
      ballEvents.sort((a, b) => a.seq - b.seq);
      const seen = new Set<number>();
      for (const evt of ballEvents) {
        if (seen.has(evt.seq)) continue;
        seen.add(evt.seq);
        if (evt.seq <= client.contiguousSeq) continue;
        if (evt.seq === client.contiguousSeq + 1) {
          const ok = send(client.ws, evt);
          if (!ok) { try { client.ws.close(1013, 'slow client'); } catch {} return; }
          client.contiguousSeq = evt.seq;
          client.lastSeq = evt.seq;
          drainPending(client);
        } else {
          if (client.pending.size < MAX_PENDING) client.pending.set(evt.seq, evt);
        }
      }
      for (const evt of otherEvents) {
        send(client.ws, evt);
      }
      client.replaying = false;
      send(client.ws, { type: 'synced', lastSeq: client.contiguousSeq });
    } catch (err) {
      logger.error({ err }, 'Replay failed');
      try { client.ws.close(1011, 'replay failed'); } catch {}
    }
  })();


}

async function ensureRedisSubscription(matchId: string): Promise<void> {
  if (redisSubscriberClients.has(matchId)) return;
  const existingPromise = redisSubscriptionPromises.get(matchId);
  if (existingPromise) {
    await existingPromise;
    return;
  }
  if (!redisService.enabled) return;
  const promise = (async () => {
    try {
      const Redis = (await import('ioredis')).default;
      const sub = new Redis(process.env.REDIS_URL || 'redis://127.0.0.1:6379');
      sub.on('error', (e: any) => logger.warn({ err: e?.message }, 'redis sub error'));
      await sub.subscribe(`krikbuzz:events:match:${matchId}`);
      sub.on('message', (_channel: string, message: string) => {
        let evt: any;
        try { evt = JSON.parse(message); } catch { return; }
        const set = clientsByMatch.get(matchId);
        if (!set) return;
        let forward: any = null;
        if (evt.type === 'ball.created') {
          forward = {
            type: 'ball',
            seq: evt.seq,
            matchId: evt.matchId || matchId,
            cycleId: evt.cycleId,
            innings: evt.ball?.innings ?? evt.ball?.inningsNumber ?? evt.innings,
            over: evt.ball?.over ?? evt.over,
            ballInOver: evt.ball?.ballInOver ?? evt.ballInOver,
            eventType: evt.ball?.eventType ?? evt.eventType,
            totalRuns: evt.ball?.totalRuns ?? evt.totalRuns,
            score: evt.ball?.score ?? (evt.ball ? { runs: evt.ball.scoreRuns, wickets: evt.ball.scoreWickets, overs: evt.ball.scoreOvers } : evt.score),
            sentAt: Date.now(),
          };
        } else if (evt.type === 'chat' || evt.type === 'commentary.created' || evt.type === 'leaderboard.updated' || evt.type === 'innings.summary' || evt.type === 'match.completed') {
          forward = evt.type === 'match.completed'
            ? { type: 'match.completed', matchId: evt.matchId || matchId, seq: evt.seq }
            : evt;
        } else {
          return;
        }
        for (const c of set) {
          if (c.replaying) {
            if (c.buffer.length < MAX_BUFFER) c.buffer.push(forward);
            else c.ws.close(1013, 'replay buffer full');
            continue;
          }
          if (forward.type === 'ball' && typeof forward.seq === 'number') {
            if (forward.seq <= c.contiguousSeq) continue;
            if (forward.seq === c.contiguousSeq + 1) {
              const ok = send(c.ws, forward);
              if (!ok) { try { c.ws.close(1013, 'slow client'); } catch {} continue; }
              c.contiguousSeq = forward.seq;
              c.lastSeq = forward.seq;
              drainPending(c);
            } else {
              if (c.pending.size < MAX_PENDING) c.pending.set(forward.seq, forward);
              // attempt gap recovery from DB
              void recoverGap(c);
            }
          } else {
            send(c.ws, forward);
          }
        }
      });
      redisSubscriberClients.set(matchId, sub);
    } catch (err) {
      logger.warn({ err }, 'Failed to create redis subscriber');
    }
  })();
  redisSubscriptionPromises.set(matchId, promise);
  await promise;
  redisSubscriptionPromises.delete(matchId);
}

async function recoverGap(client: WsClient): Promise<void> {
  try {
    const match = await prisma.match.findFirst({ where: { OR: [{ publicId: client.matchId }, { id: client.matchId }] }, select: { lastSeq: true } });
    const highWater = match?.lastSeq ?? client.contiguousSeq;
    // fetch missing balls from contiguousSeq+1..highWater
    const dbMatch = await prisma.match.findFirst({ where: { OR: [{ publicId: client.matchId }, { id: client.matchId }] }, select: { id: true } });
    if (!dbMatch) return;
    const balls = await prisma.ball.findMany({
      where: { matchId: dbMatch.id, seq: { gt: client.contiguousSeq, lte: highWater } },
      orderBy: { seq: 'asc' },
    });
    for (const b of balls) {
      if (b.seq <= client.contiguousSeq) continue;
      if (b.seq !== client.contiguousSeq + 1) break;
      const evt = {
        type: 'ball',
        seq: b.seq,
        matchId: client.matchId,
        cycleId: b.cycleId,
        innings: b.inningsNumber,
        over: b.over,
        ballInOver: b.ballInOver,
        eventType: b.eventType,
        totalRuns: b.totalRuns,
        score: { runs: b.scoreRuns, wickets: b.scoreWickets, overs: b.scoreOvers },
        sentAt: Date.now(),
      };
      const ok = send(client.ws, evt);
      if (!ok) { try { client.ws.close(1013, 'slow client'); } catch {} return; }
      client.contiguousSeq = b.seq;
      client.lastSeq = b.seq;
      client.pending.delete(b.seq);
      drainPending(client);
    }
  } catch (err) {
    logger.warn({ err }, 'Gap recovery failed');
  }
}

export function attachWebSocketServer(server: Server): void {
  wss = new WebSocketServer({ noServer: true, maxPayload: MAX_PAYLOAD });
  server.on('upgrade', (req, socket, head) => {
    const url = req.url || '';
    if (url.split('?')[0] !== '/ws') {
      socket.destroy();
      return;
    }
    wss!.handleUpgrade(req, socket, head, (ws) => {
      void handleConnection(ws, req).catch(() => ws.close(1011, 'initialization failed'));
    });
  });

  const interval = setInterval(() => {
    for (const set of clientsByMatch.values()) {
      for (const c of set) {
        if (!c.alive) {
          try { c.ws.terminate(); } catch {}
          continue;
        }
        c.alive = false;
        try { c.ws.ping(); } catch {}
      }
    }
  }, HEARTBEAT_MS);
  interval.unref();
  const metrics = setInterval(() => {
    const replica = process.env.API_REPLICA;
    if (replica) void redisService.setJson('krikbuzz:ws:' + replica, getWsMetrics(), 15);
  }, 4000);
  metrics.unref();

  process.on('SIGTERM', () => {
    if (wss) wss.close();
    for (const sub of redisSubscriberClients.values()) {
      try { sub.disconnect(); } catch {}
    }
  });
}

export function getWsMetrics(): { totalConnections: number; matches: Record<string, number> } {
  const matches: Record<string, number> = {};
  for (const [m, set] of clientsByMatch.entries()) matches[m] = set.size;
  return { totalConnections, matches };
}

export async function clusterMetrics() {
  const replica = process.env.API_REPLICA;
  const local = getWsMetrics();
  if (!replica) return { ...local, replicas: { local } };
  const other = replica === 'api-1' ? 'api-2' : 'api-1';
  const remote = await redisService.getJson<typeof local>('krikbuzz:ws:' + other);
  const matches = { ...local.matches };
  for (const [id, count] of Object.entries(remote?.matches ?? {})) matches[id] = (matches[id] ?? 0) + count;
  return { totalConnections: local.totalConnections + (remote?.totalConnections ?? 0),
    matches, replicas: { [replica]: local, [other]: remote } };
}
