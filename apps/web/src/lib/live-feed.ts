'use client';

import * as React from 'react';
import { useQuery } from '@tanstack/react-query';
import type { BallDto, MatchDetailDto } from '@krikbuzz/contracts';
import { apiFetch } from './api';
import { queryKeys } from './api-hooks';
import { useAuthStore } from './auth-store';

/**
 * Live match feed abstraction.
 *
 * Phase 1 polls the REST API through TanStack Query. The UI only consumes the
 * `MatchFeed` shape below, so a Phase 2 WebSocket transport can replace the
 * internals of `useMatchFeed` without rewriting any component.
 */

export const LIVE_POLL_MS = 2500;
const ERROR_POLL_MS = 5000;
const BALL_HIGHLIGHT_MS = 3200;

export type FeedConnection = 'connecting' | 'live' | 'syncing' | 'reconnecting' | 'offline' | 'paused' | 'disabled';

export interface MatchFeed {
  match: MatchDetailDto | undefined;
  isLoading: boolean;
  isError: boolean;
  error: unknown;
  refetch: () => void;
  connection: FeedConnection;
  /** True while the active match is live / at innings break and polling is on. */
  isLive: boolean;
  /** Most recent delivery received during this session, for tasteful boundary/wicket animations. */
  lastBall: BallDto | null;
  lastBallAt: number | null;
  /** Client timestamp (ms) of the last successful fetch. */
  dataUpdatedAt: number;
}

function useOnline(): boolean {
  return React.useSyncExternalStore(
    (onChange) => {
      window.addEventListener('online', onChange);
      window.addEventListener('offline', onChange);
      return () => {
        window.removeEventListener('online', onChange);
        window.removeEventListener('offline', onChange);
      };
    },
    () => navigator.onLine,
    () => true,
  );
}

function usePageVisible(): boolean {
  return React.useSyncExternalStore(
    (onChange) => {
      document.addEventListener('visibilitychange', onChange);
      return () => document.removeEventListener('visibilitychange', onChange);
    },
    () => document.visibilityState === 'visible',
    () => true,
  );
}

/** Ticking clock for honest "updated Xs ago" labels. */
export function useNow(intervalMs = 1000): number {
  const [now, setNow] = React.useState(() => Date.now());
  React.useEffect(() => {
    const timer = window.setInterval(() => setNow(Date.now()), intervalMs);
    return () => window.clearInterval(timer);
  }, [intervalMs]);
  return now;
}

export function useMatchFeed(matchId: string, options: { enabled?: boolean } = {}): MatchFeed {
  const enabled = options.enabled ?? true;
  const online = useOnline();
  const visible = usePageVisible();
  // Account preference: when live auto-refresh is disabled, live pages stop polling.
  const autoRefreshEnabled = useAuthStore((state) => state.preferences?.liveRefreshEnabled ?? true);

  const query = useQuery({
    queryKey: queryKeys.match(matchId),
    queryFn: () => apiFetch<MatchDetailDto>(`/api/matches/${encodeURIComponent(matchId)}`),
    enabled: enabled && Boolean(matchId),
    staleTime: 0,
    // Poll only while the match is active; retry on failures on a slower cadence.
    refetchInterval: (q) => {
      if (!autoRefreshEnabled) return false;
      const status = q.state.data?.status;
      if (status === 'live' || status === 'innings_break') return LIVE_POLL_MS;
      if (q.state.status === 'error') return ERROR_POLL_MS;
      return false;
    },
    refetchIntervalInBackground: false,
    refetchOnWindowFocus: true,
    retry: 2,
    retryDelay: (attempt) => Math.min(1200 * 2 ** attempt, 5000),
  });

  const match = query.data;
  const latestSeq = match?.live?.lastSeq ?? match?.lastSeq ?? null;
  const recent = match?.live?.recentBalls;
  const latestBall = recent && recent.length > 0 ? recent[recent.length - 1] : null;

  const [lastBall, setLastBall] = React.useState<BallDto | null>(null);
  const [lastBallAt, setLastBallAt] = React.useState<number | null>(null);
  const seenSeqRef = React.useRef<number | null>(null);

  const latestBallId = latestBall?.id ?? null;
  const latestBallSeq = latestBall?.seq ?? null;

  React.useEffect(() => {
    if (latestSeq === null) return;
    if (seenSeqRef.current === null) {
      seenSeqRef.current = latestSeq;
      return;
    }
    if (latestSeq > seenSeqRef.current && latestBallId) {
      seenSeqRef.current = latestSeq;
      // The snapshot only carries the latest ball of the poll; older missed balls are in the timeline.
      let cancelled = false;
      void apiFetch<{ balls: BallDto[] }>(
        `/api/matches/${encodeURIComponent(matchId)}/balls?since=${Math.max(0, latestSeq - 3)}`,
      )
        .then((result) => {
          if (cancelled) return;
          const newest = result.balls[result.balls.length - 1];
          if (newest) {
            setLastBall(newest);
            setLastBallAt(Date.now());
          }
        })
        .catch(() => {
          // Animation is optional; the score has already updated.
        });
      const timer = window.setTimeout(() => {
        setLastBall(null);
        setLastBallAt(null);
      }, BALL_HIGHLIGHT_MS);
      return () => {
        cancelled = true;
        window.clearTimeout(timer);
      };
    }
    if (latestSeq !== seenSeqRef.current) seenSeqRef.current = latestSeq;
    return undefined;
  }, [latestSeq, latestBallId, latestBallSeq, matchId]);

  const isLive = match?.status === 'live' || match?.status === 'innings_break';

  let connection: FeedConnection;
  if (!online) connection = 'offline';
  else if (!visible) connection = 'paused';
  else if (!autoRefreshEnabled) connection = 'disabled';
  else if (query.isError) connection = 'reconnecting';
  else if (query.isLoading) connection = 'connecting';
  else if (query.isFetching) connection = 'syncing';
  else connection = 'live';

  return {
    match,
    isLoading: query.isLoading,
    isError: query.isError,
    error: query.error,
    refetch: () => {
      void query.refetch();
    },
    connection,
    isLive,
    lastBall,
    lastBallAt,
    dataUpdatedAt: query.dataUpdatedAt,
  };
}
