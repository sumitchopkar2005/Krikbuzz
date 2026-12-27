'use client';

import * as React from 'react';
import { keepPreviousData, useQuery, useQueryClient } from '@tanstack/react-query';
import type {
  AdminDashboardDto,
  AdminPlayerListDto,
  AdminSimulatorStatusDto,
  AdminSystemHealthDto,
  AdminTeamListDto,
  AuditLogDto,
  BallsResponseDto,
  CommentaryResponseDto,
  CyclesResponseDto,
  MatchListItemDto,
  MatchStatsDto,
  PartnershipsResponseDto,
  PlayerDetailDto,
  ScorecardDto,
  TeamDetailDto,
  TeamListItemDto,
} from '@krikbuzz/contracts';
import { apiFetch } from './api';
import { readOffline, writeOffline } from './offline-cache';

export function buildQuery(params: Record<string, string | number | boolean | null | undefined>): string {
  const search = new URLSearchParams();
  for (const [key, value] of Object.entries(params)) {
    if (value !== undefined && value !== null && value !== '') search.set(key, String(value));
  }
  const query = search.toString();
  return query ? `?${query}` : '';
}

export const queryKeys = {
  matches: (filters: MatchListFilters) => ['matches', filters.status, filters.q ?? '', filters.limit ?? 60] as const,
  match: (id: string) => ['match', id] as const,
  scorecard: (id: string, cycleId?: string) => ['scorecard', id, cycleId ?? 'current'] as const,
  stats: (id: string, cycleId?: string) => ['stats', id, cycleId ?? 'current'] as const,
  cycles: (id: string) => ['cycles', id] as const,
  partnerships: (id: string, cycleId?: string) => ['partnerships', id, cycleId ?? 'current'] as const,
  commentary: (id: string, params: CommentaryParams) =>
    [
      'commentary',
      id,
      params.cycleId ?? 'current',
      params.innings ?? 'all',
      params.filter ?? 'all',
      params.beforeSeq ?? 'latest',
      params.limit ?? 40,
    ] as const,
  teams: () => ['teams'] as const,
  team: (id: string) => ['team', id] as const,
  player: (id: string) => ['player', id] as const,
  adminDashboard: () => ['admin', 'dashboard'] as const,
  simulatorStatus: () => ['admin', 'simulator'] as const,
  systemHealth: () => ['admin', 'system-health'] as const,
  auditLogs: (page: number, limit: number) => ['admin', 'audit-logs', page, limit] as const,
  adminTeams: () => ['admin', 'teams'] as const,
  adminPlayers: (teamId?: string) => ['admin', 'players', teamId ?? 'all'] as const,
};

export interface MatchListFilters {
  status?: 'all' | 'live' | 'upcoming' | 'completed' | 'innings_break' | 'abandoned';
  q?: string;
  limit?: number;
}

export interface CommentaryParams {
  cycleId?: string;
  innings?: 1 | 2;
  filter?: 'all' | 'wickets' | 'boundaries' | 'extras';
  limit?: number;
  beforeSeq?: number;
  /** Poll for new commentary while the match is live (ignored for paginated older pages). */
  live?: boolean;
}

/** Polling cadence for live match data (Phase 1 temporary transport until WebSockets land in Phase 2). */
export const LIVE_POLL_MS = 2500;

export function useMatchesQuery(filters: MatchListFilters = {}) {
  const status = filters.status ?? 'all';
  const query = buildQuery({ status, q: filters.q, limit: filters.limit ?? 60 });
  return useQuery({
    queryKey: queryKeys.matches({ status, q: filters.q, limit: filters.limit }),
    queryFn: () => apiFetch<{ matches: MatchListItemDto[]; total: number }>(`/api/matches${query}`),
    placeholderData: keepPreviousData,
    refetchInterval: (query) => {
      if (status === 'live') return 5000;
      return query.state.data?.matches.some((match) => match.status === 'live' || match.status === 'innings_break')
        ? 5000
        : false;
    },
  });
}

export function useTeamsQuery() {
  return useQuery({
    queryKey: queryKeys.teams(),
    queryFn: () => apiFetch<{ teams: TeamListItemDto[] }>('/api/teams'),
  });
}

export function useTeamQuery(id: string) {
  return useQuery({
    queryKey: queryKeys.team(id),
    queryFn: () => apiFetch<{ team: TeamDetailDto }>(`/api/teams/${encodeURIComponent(id)}`),
    enabled: Boolean(id),
  });
}

export function usePlayerQuery(id: string) {
  return useQuery({
    queryKey: queryKeys.player(id),
    queryFn: () => apiFetch<{ player: PlayerDetailDto }>(`/api/players/${encodeURIComponent(id)}`),
    enabled: Boolean(id),
  });
}

export function useScorecardQuery(id: string, cycleId?: string, live = false) {
  const cacheKey = `scorecard:${id}:${cycleId ?? 'current'}`;
  const queryClient = useQueryClient();
  const query = useQuery({
    queryKey: queryKeys.scorecard(id, cycleId),
    queryFn: async () => {
      const data = await apiFetch<ScorecardDto>(`/api/matches/${encodeURIComponent(id)}/scorecard${buildQuery({ cycleId })}`);
      writeOffline(cacheKey, data);
      return data;
    },
    enabled: Boolean(id),
    refetchInterval: live ? 3000 : false,
    refetchIntervalInBackground: false,
  });
  // Seed from the offline snapshot after mount to avoid SSR hydration mismatches.
  React.useEffect(() => {
    if (!id) return;
    const cached = readOffline<ScorecardDto>(cacheKey);
    if (cached) queryClient.setQueryData(queryKeys.scorecard(id, cycleId), (old: ScorecardDto | undefined) => old ?? cached);
  }, [id, cycleId, cacheKey, queryClient]);
  return query;
}

export function useStatsQuery(id: string, cycleId?: string, live = false) {
  return useQuery({
    queryKey: queryKeys.stats(id, cycleId),
    queryFn: () => apiFetch<MatchStatsDto>(`/api/matches/${encodeURIComponent(id)}/stats${buildQuery({ cycleId })}`),
    enabled: Boolean(id),
    refetchInterval: live ? 4000 : false,
    refetchIntervalInBackground: false,
  });
}

export function useCyclesQuery(id: string) {
  return useQuery({
    queryKey: queryKeys.cycles(id),
    queryFn: () => apiFetch<CyclesResponseDto>(`/api/matches/${encodeURIComponent(id)}/cycles`),
    enabled: Boolean(id),
  });
}

export function usePartnershipsQuery(id: string, cycleId?: string) {
  return useQuery({
    queryKey: queryKeys.partnerships(id, cycleId),
    queryFn: () =>
      apiFetch<PartnershipsResponseDto>(
        `/api/matches/${encodeURIComponent(id)}/partnerships${buildQuery({ cycleId })}`,
      ),
    enabled: Boolean(id),
  });
}

export function useCommentaryQuery(id: string, params: CommentaryParams = {}) {
  const effective: CommentaryParams = { filter: 'all', limit: 40, ...params };
  return useQuery({
    queryKey: queryKeys.commentary(id, effective),
    queryFn: () =>
      apiFetch<CommentaryResponseDto>(
        `/api/matches/${encodeURIComponent(id)}/commentary${buildQuery({
          cycleId: effective.cycleId,
          innings: effective.innings,
          filter: effective.filter,
          limit: effective.limit,
          beforeSeq: effective.beforeSeq,
        })}`,
      ),
    enabled: Boolean(id),
    placeholderData: keepPreviousData,
    refetchInterval: effective.live && effective.beforeSeq === undefined ? 2500 : false,
    refetchIntervalInBackground: false,
  });
}

export function useAdminDashboardQuery() {
  return useQuery({
    queryKey: queryKeys.adminDashboard(),
    queryFn: () => apiFetch<AdminDashboardDto>('/api/admin/dashboard'),
    refetchInterval: 10_000,
  });
}

export function useSimulatorStatusQuery(poll = true) {
  return useQuery({
    queryKey: queryKeys.simulatorStatus(),
    queryFn: () => apiFetch<AdminSimulatorStatusDto>('/api/admin/simulator/status'),
    refetchInterval: poll ? 5000 : false,
  });
}

export function useSystemHealthQuery() {
  return useQuery({
    queryKey: queryKeys.systemHealth(),
    queryFn: () => apiFetch<AdminSystemHealthDto>('/api/admin/system/health'),
    refetchInterval: 10_000,
  });
}

export function useAuditLogsQuery(page: number, limit = 25) {
  return useQuery({
    queryKey: queryKeys.auditLogs(page, limit),
    queryFn: () =>
      apiFetch<{ logs: AuditLogDto[]; total: number; page: number; limit: number }>(
        `/api/admin/audit-logs${buildQuery({ page, limit })}`,
      ),
    placeholderData: keepPreviousData,
  });
}

export function useAdminTeamsQuery() {
  return useQuery({ queryKey: queryKeys.adminTeams(), queryFn: () => apiFetch<AdminTeamListDto>('/api/admin/teams') });
}

export function useAdminPlayersQuery(teamId?: string) {
  return useQuery({
    queryKey: queryKeys.adminPlayers(teamId),
    queryFn: () => apiFetch<AdminPlayerListDto>(`/api/admin/players${buildQuery({ teamId })}`),
    placeholderData: keepPreviousData,
  });
}

/** Fetch every replay delivery after a sequence cursor. Used by the load smoke test and future WS reconnect logic. */
export async function fetchBallsSince(id: string, since: number, signal?: AbortSignal): Promise<BallsResponseDto> {
  return apiFetch<BallsResponseDto>(`/api/matches/${encodeURIComponent(id)}/balls?since=${since}`, { signal });
}
