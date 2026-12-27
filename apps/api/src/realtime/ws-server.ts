import { WebSocketServer, WebSocket } from 'ws';
import type { IncomingMessage } from 'http';
import type { Server } from 'http';
import { prisma } from '@krikbuzz/database';
import { logger } from '../logger';
import { redisService } from '../services/redis';

interface WsClient {
  ws: WebSocket;
  matchId: string;
  since: number;
  lastSeq: number;
  instanceId: string;
  alive: boolean;
  buffer: any[];
  replaying: boolean;
}

const MAX_CONNECTIONS = Number(process.env.WS_MAX_CONNECTIONS || 500);
const MAX_PAYLOAD = 64 * 1024;
const HEARTBEAT_MS = 30_000;

const clientsByMatch = new Map<string, Set<WsClient>>();
let totalConnections = 0;
const instanceId = `api-${process.pid}-${Math.random().toString(36).slice(2, 8)}`;

let wss: WebSocketServer | null = null;
const redisSubscriberClients = new Map<string, any>();

function send(ws: WebSocket, data: unknown): boolean {
  if (ws.readyState !== WebSocket.OPEN) return false;
  try {
    // backpressure: if buffered amount too high, drop (slow client protection)
    if (ws.bufferedAmount > 1024 * 1024) return false;
    ws.send(JSON.stringify(data));
    return true;
  } catch {
    return false;
  }
}

async function replayBalls(client: WsClient, highWater: number): Promise<void> {
  const match = await prisma.match.findFirst({ where: { OR: [{ publicId: client.matchId }, { id: client.matchId }] }, select: { id: true } });
  if (!match) return;
  const batchSize = 500;
  let cursor = client.lastSeq;
  while (true) {
    const balls = await prisma.ball.findMany({
      where: { matchId: match.id, seq: { gt: cursor, lte: highWater } },
      orderBy: { seq: 'asc' },
      take: batchSize,
    });
    if (balls.length === 0) break;
    for (const b of balls) {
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
      };
      // dedup: skip if already sent (lastSeq advanced)
      if (b.seq <= client.lastSeq) continue;
      send(client.ws, evt);
      client.lastSeq = b.seq;
    }
    cursor = balls[balls.length - 1].seq;
    if (balls.length < batchSize) break;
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
  if (!matchId) {
    ws.close(1008, 'matchId required');
    return;
  }
  const since = Number(sinceRaw);
  if (!Number.isInteger(since) || since < 0) {
    ws.close(1008, 'invalid since');
    return;
  }
  // origin validation: configured app origin, local demo origins, or the same host the browser requested.
  const origin = req.headers.origin;
  if (origin) {
    const allowed = new Set([process.env.WEB_ORIGIN || 'http://localhost:3000', 'http://localhost:3000', 'http://127.0.0.1:3000']);
    const forwardedHost = String(req.headers['x-forwarded-host'] || req.headers.host || '').split(',')[0]?.trim();
    const forwardedProto = String(req.headers['x-forwarded-proto'] || 'http').split(',')[0]?.trim();
    if (forwardedHost) allowed.add(`${forwardedProto}://${forwardedHost}`);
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
    instanceId,
    alive: true,
    buffer: [],
    replaying: true,
  };

  if (!clientsByMatch.has(matchId)) clientsByMatch.set(matchId, new Set());
  clientsByMatch.get(matchId)!.add(client);

  // capture high-water mark
  const match = await prisma.match.findFirst({ where: { OR: [{ publicId: matchId }, { id: matchId }] }, select: { lastSeq: true } });
  const highWater = match?.lastSeq ?? since;

  // register for live events before replay (so we don't miss)
  // subscribe redis channel for this match if not already
  await ensureRedisSubscription(matchId);

  // replay in background
  (async () => {
    try {
      await replayBalls(client, highWater);
      // flush buffered live events
      const buffered = client.buffer.splice(0);
      const seen = new Set<number>();
      for (const evt of buffered) {
        if (evt.seq <= client.lastSeq) continue;
        if (seen.has(evt.seq)) continue;
        seen.add(evt.seq);
        send(client.ws, evt);
        client.lastSeq = Math.max(client.lastSeq, evt.seq);
      }
      client.replaying = false;
      send(client.ws, { type: 'synced', lastSeq: client.lastSeq });
    } catch (err) {
      logger.error({ err }, 'Replay failed');
      try { client.ws.close(1011, 'replay failed'); } catch {}
    }
  })();

  ws.on('pong', () => { client.alive = true; });
  ws.on('message', (raw) => {
    // handle client messages (ping etc.) - validate size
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
  ws.on('close', () => {
    totalConnections = Math.max(0, totalConnections - 1);
    clientsByMatch.get(matchId)?.delete(client);
  });
  ws.on('error', () => {
    totalConnections = Math.max(0, totalConnections - 1);
    clientsByMatch.get(matchId)?.delete(client);
  });
}

async function ensureRedisSubscription(matchId: string): Promise<void> {
  if (redisSubscriberClients.has(matchId)) return;
  if (!redisService.enabled) return;
  // use ioredis for subscriber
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
      let forward: any;
      if (evt.type === 'ball.created') {
        forward = {
          type: 'ball',
          seq: evt.seq,
          matchId: evt.matchId || matchId,
          cycleId: evt.cycleId,
          innings: evt.ball?.inningsNumber ?? evt.innings,
          over: evt.ball?.over ?? evt.over,
          ballInOver: evt.ball?.ballInOver ?? evt.ballInOver,
          eventType: evt.ball?.eventType ?? evt.eventType,
          totalRuns: evt.ball?.totalRuns ?? evt.totalRuns,
          score: evt.ball ? { runs: evt.ball.scoreRuns, wickets: evt.ball.scoreWickets, overs: evt.ball.scoreOvers } : evt.score,
          sentAt: Date.now(),
        };
      } else if (evt.type === 'chat') {
        forward = evt;
      } else if (evt.type === 'commentary.created') {
        forward = evt;
      } else if (evt.type === 'leaderboard.updated') {
        forward = evt;
      } else if (evt.type === 'match.completed') {
        forward = { type: 'match.completed', matchId: evt.matchId || matchId, seq: evt.seq };
      } else {
        return;
      }
      for (const c of set) {
        if (c.replaying && forward.seq) {
          c.buffer.push(forward);
        } else if (c.replaying) {
          // non-seq events buffered? send immediately to avoid loss
          send(c.ws, forward);
        } else {
          if (forward.seq && forward.seq <= c.lastSeq) continue;
          send(c.ws, forward);
          if (forward.seq) c.lastSeq = Math.max(c.lastSeq, forward.seq);
        }
      }
    });
    redisSubscriberClients.set(matchId, sub);
  } catch (err) {
    logger.warn({ err }, 'Failed to create redis subscriber');
  }
}

export function attachWebSocketServer(server: Server): void {
  wss = new WebSocketServer({ noServer: true, maxPayload: MAX_PAYLOAD });
  server.on('upgrade', (req, socket, head) => {
    const url = req.url || '';
    if (!url.startsWith('/ws')) {
      socket.destroy();
      return;
    }
    wss!.handleUpgrade(req, socket, head, (ws) => {
      void handleConnection(ws, req);
    });
  });

  // heartbeat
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

  // graceful shutdown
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
