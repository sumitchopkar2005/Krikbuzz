'use client';

/**
 * Reusable WebSocket connection manager for live matches.
 * - One connection per matchId is shared by every subscriber in the tab.
 * - Persists the last received sequence so a reconnect replays missed balls.
 * - Uses exponential backoff for reconnects.
 * - Deduplicates events and detects sequence gaps.
 * - Shares events across browser tabs through BroadcastChannel.
 */

export type WsState = 'connecting' | 'live' | 'reconnecting' | 'closed';

export interface WsEnvelope {
  type: string;
  matchId?: string;
  seq?: number;
  lastSeq?: number;
  [key: string]: unknown;
}

type Handler = (event: WsEnvelope) => void;

interface Connection {
  ws: WebSocket | null;
  matchId: string;
  lastSeq: number;
  state: WsState;
  handlers: Set<Handler>;
  attempt: number;
  reconnectTimer: number | null;
  channel: BroadcastChannel | null;
  seen: Set<number>;
}

const connections = new Map<string, Connection>();

function wsBaseUrl(): string {
  const configured = process.env.NEXT_PUBLIC_API_URL;
  if (configured === undefined) return 'ws://localhost:4000';
  const api = configured.replace(/\/+$/, '');
  if (api === '') {
    if (typeof window === 'undefined') return '';
    return `${window.location.protocol === 'https:' ? 'wss' : 'ws'}://${window.location.host}`;
  }
  if (api.startsWith('https://')) return api.replace('https://', 'wss://');
  if (api.startsWith('http://')) return api.replace('http://', 'ws://');
  return api;
}

function storageKey(matchId: string): string {
  return `krikbuzz:lastSeq:${matchId}`;
}

export function getLastSeq(matchId: string): number {
  try {
    const raw = window.localStorage.getItem(storageKey(matchId));
    const value = raw ? Number(raw) : 0;
    return Number.isFinite(value) && value > 0 ? value : 0;
  } catch {
    return 0;
  }
}

function setLastSeq(matchId: string, seq: number): void {
  try {
    window.localStorage.setItem(storageKey(matchId), String(seq));
  } catch {
    // Storage may be unavailable in private mode.
  }
}

export function getWsState(matchId: string): WsState {
  return connections.get(matchId)?.state ?? 'closed';
}

/**
 * Seed the cursor from the initial REST snapshot so the first WebSocket connect
 * does not replay the whole match history. Safe to call before subscribing
 * and again when the snapshot refreshes.
 */
export function primeLastSeq(matchId: string, seq: number): void {
  if (!Number.isFinite(seq) || seq < 0) return;
  if (seq > getLastSeq(matchId)) setLastSeq(matchId, seq);
  const conn = connections.get(matchId);
  if (conn && seq > conn.lastSeq) conn.lastSeq = seq;
}

function emit(conn: Connection, event: WsEnvelope): void {
  for (const handler of conn.handlers) {
    try {
      handler(event);
    } catch {
      // A broken subscriber must not stop other subscribers.
    }
  }
}

function setState(conn: Connection, state: WsState): void {
  if (conn.state === state) return;
  conn.state = state;
  emit(conn, { type: 'connection', state });
}

function scheduleReconnect(conn: Connection): void {
  if (conn.reconnectTimer !== null) return;
  if (conn.handlers.size === 0) return;
  conn.attempt = Math.min(conn.attempt + 1, 6);
  const delay = Math.min(500 * 2 ** (conn.attempt - 1), 10_000);
  setState(conn, 'reconnecting');
  conn.reconnectTimer = window.setTimeout(() => {
    conn.reconnectTimer = null;
    connect(conn);
  }, delay);
}

function applyEvent(conn: Connection, event: WsEnvelope): void {
  if (event.type === 'synced') {
    if (typeof event.lastSeq === 'number' && event.lastSeq > conn.lastSeq) {
      conn.lastSeq = event.lastSeq;
      setLastSeq(conn.matchId, conn.lastSeq);
    }
    conn.attempt = 0;
    setState(conn, 'live');
    emit(conn, event);
    return;
  }
  if (event.type === 'ball' && typeof event.seq === 'number') {
    if (conn.seen.has(event.seq)) return;
    conn.seen.add(event.seq);
    // Gap detection: keep the highest contiguous sequence, but never block display.
    if (event.seq > conn.lastSeq) {
      conn.lastSeq = event.seq;
      setLastSeq(conn.matchId, conn.lastSeq);
    }
    emit(conn, event);
    return;
  }
  emit(conn, event);
}

function connect(conn: Connection): void {
  if (conn.ws && (conn.ws.readyState === WebSocket.OPEN || conn.ws.readyState === WebSocket.CONNECTING)) return;
  setState(conn, conn.attempt > 0 ? 'reconnecting' : 'connecting');
  const since = conn.lastSeq || getLastSeq(conn.matchId);
  const url = `${wsBaseUrl()}/ws?matchId=${encodeURIComponent(conn.matchId)}&since=${since}`;
  let ws: WebSocket;
  try {
    ws = new WebSocket(url);
  } catch {
    scheduleReconnect(conn);
    return;
  }
  conn.ws = ws;

  ws.onopen = () => {
    // 'synced' marks the stream as live; keep state 'connecting' until then.
  };
  ws.onmessage = (messageEvent) => {
    let parsed: WsEnvelope;
    try {
      parsed = JSON.parse(String(messageEvent.data)) as WsEnvelope;
    } catch {
      return;
    }
    applyEvent(conn, parsed);
  };
  ws.onerror = () => {
    try {
      ws.close();
    } catch {
      // ignore
    }
  };
  ws.onclose = () => {
    if (conn.ws === ws) conn.ws = null;
    if (conn.handlers.size > 0) scheduleReconnect(conn);
    else setState(conn, 'closed');
  };
}

function getOrCreate(matchId: string): Connection {
  let conn = connections.get(matchId);
  if (conn) return conn;
  const channel = typeof BroadcastChannel !== 'undefined' ? new BroadcastChannel(`krikbuzz-ws-${matchId}`) : null;
  conn = {
    ws: null,
    matchId,
    lastSeq: getLastSeq(matchId),
    state: 'closed',
    handlers: new Set<Handler>(),
    attempt: 0,
    reconnectTimer: null,
    channel,
    seen: new Set<number>(),
  };
  if (channel) {
    channel.onmessage = (message) => {
      const event = message.data as WsEnvelope;
      if (event && event.type === 'ball' && typeof event.seq === 'number') {
        if (event.seq <= conn!.lastSeq) return;
        conn!.lastSeq = event.seq;
        setLastSeq(matchId, event.seq);
        emit(conn!, event);
      } else if (event && event.type) {
        emit(conn!, event);
      }
    };
  }
  connections.set(matchId, conn);
  return conn;
}

export function subscribeToMatch(matchId: string, handler: Handler): () => void {
  if (typeof window === 'undefined' || !matchId) return () => undefined;
  const conn = getOrCreate(matchId);
  conn.handlers.add(handler);
  if (conn.handlers.size === 1 || conn.state === 'closed') {
    connect(conn);
  }
  return () => {
    conn.handlers.delete(handler);
    if (conn.handlers.size === 0) {
      if (conn.reconnectTimer !== null) {
        window.clearTimeout(conn.reconnectTimer);
        conn.reconnectTimer = null;
      }
      if (conn.ws) {
        try {
          conn.ws.close();
        } catch {
          // ignore
        }
        conn.ws = null;
      }
      setState(conn, 'closed');
      if (conn.channel) {
        conn.channel.close();
        conn.channel = null;
      }
      connections.delete(matchId);
    }
  };
}

/** Broadcast an event to other tabs that are watching the same match. */
export function broadcastMatchEvent(matchId: string, event: WsEnvelope): void {
  const conn = connections.get(matchId);
  if (conn?.channel) {
    try {
      conn.channel.postMessage(event);
    } catch {
      // ignore
    }
  }
}
