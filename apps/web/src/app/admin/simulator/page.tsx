'use client';

import * as React from 'react';
import Link from 'next/link';
import { useQueryClient } from '@tanstack/react-query';
import { AlertTriangle, Loader2, Pause, Play, RefreshCw, Zap } from 'lucide-react';
import { toast } from 'sonner';
import type { BallDto } from '@krikbuzz/contracts';
import { Badge } from '@/components/ui/badge';
import { Alert, ErrorState, Skeleton } from '@/components/ui/feedback';
import { Button } from '@/components/ui/button';
import { Card, CardContent, CardDescription, CardHeader, CardTitle } from '@/components/ui/card';
import { AdminPageHeader, KeyValue } from '@/components/admin/admin-ui';
import { ballHeadline } from '@/lib/ball-text';
import { apiFetch, errorMessage } from '@/lib/api';
import { useSimulatorStatusQuery } from '@/lib/api-hooks';
import { useNow } from '@/lib/live-feed';
import { cn, formatClock, formatUptime, relativeSeconds } from '@/lib/utils';

interface SimulateResponse {
  matchId: string;
  cycleId: string;
  cycleNumber: number;
  cycleStarted: boolean;
  seq: number;
  lastSeq: number;
  inningsNumber: number;
  matchStatus: string;
  idempotent: boolean;
  ball: BallDto;
  events: Array<{ type: string; title: string; description: string }>;
  result: { resultType: string; winnerTeamId: string | null; summary: string } | null;
}

function newIdempotencyKey(): string {
  if (typeof crypto !== 'undefined' && typeof crypto.randomUUID === 'function') return crypto.randomUUID();
  return `sim-${Date.now().toString(36)}-${Math.random().toString(36).slice(2, 10)}`;
}

export default function AdminSimulatorPage() {
  const queryClient = useQueryClient();
  const { data, isLoading, isError, error, refetch, isFetching } = useSimulatorStatusQuery(true);
  const now = useNow(1000);
  const [busy, setBusy] = React.useState<'simulate' | 'pause' | 'start' | null>(null);
  const [actionError, setActionError] = React.useState<string | null>(null);
  const [lastStep, setLastStep] = React.useState<SimulateResponse | null>(null);

  const refreshAdmin = async () => {
    await Promise.all([
      queryClient.invalidateQueries({ queryKey: ['admin'] }),
      queryClient.invalidateQueries({ queryKey: ['match', 'demo'] }),
    ]);
  };

  const simulateNow = async () => {
    setBusy('simulate');
    setActionError(null);
    try {
      const result = await apiFetch<SimulateResponse>('/api/matches/demo/simulate', {
        method: 'POST',
        body: {},
        idempotencyKey: newIdempotencyKey(),
      });
      setLastStep(result);
      toast.success(`Delivery #${result.seq} saved to the demo match`);
      await refreshAdmin();
    } catch (simulateError) {
      setActionError(errorMessage(simulateError));
    } finally {
      setBusy(null);
    }
  };

  const setSimulatorState = async (action: 'pause' | 'start') => {
    setBusy(action);
    setActionError(null);
    try {
      await apiFetch(action === 'pause' ? '/api/admin/simulator/pause' : '/api/admin/simulator/start', {
        method: 'POST',
        body: action === 'pause' ? { reason: 'Paused from admin panel' } : {},
      });
      toast.success(action === 'pause' ? 'Simulator pause requested' : 'Simulator resumed');
      await refreshAdmin();
    } catch (stateError) {
      setActionError(errorMessage(stateError));
    } finally {
      setBusy(null);
    }
  };

  if (isLoading && !data) {
    return (
      <div className="space-y-4" aria-busy="true" aria-label="Loading simulator status">
        <Skeleton className="h-9 w-48" />
        <div className="grid grid-cols-1 gap-4 lg:grid-cols-2">
          <Skeleton className="h-96" />
          <Skeleton className="h-72" />
        </div>
      </div>
    );
  }

  if (isError && !data) {
    return (
      <ErrorState
        title="We could not load simulator status"
        message={errorMessage(error)}
        onRetry={() => void refetch()}
      />
    );
  }
  if (!data) return null;

  const heartbeatAge = data.heartbeatAt ? Math.max(0, (now - new Date(data.heartbeatAt).getTime()) / 1000) : null;
  const stale = heartbeatAge !== null && heartbeatAge > 15;

  return (
    <div className="space-y-5">
      <AdminPageHeader
        title="Simulator"
        description="Status and controls for the always-live demo match simulator. Status refreshes every 5 seconds."
        actions={
          <Button variant="outline" size="sm" onClick={() => void refetch()} disabled={isFetching}>
            <RefreshCw className={cn(isFetching && 'animate-spin')} aria-hidden />
            {isFetching ? 'Refreshing…' : 'Refresh'}
          </Button>
        }
      />

      {actionError ? <Alert variant="error">{actionError}</Alert> : null}

      <div className="grid grid-cols-1 gap-4 lg:grid-cols-[minmax(0,1.15fr)_minmax(0,0.85fr)] lg:items-start">
        <div className="space-y-4">
          <Card>
            <CardHeader className="flex-row items-center justify-between pb-2">
              <CardTitle>Demo simulator status</CardTitle>
              <Badge variant={data.running ? 'accent' : 'destructive'} className="gap-1.5">
                <span
                  className={cn(
                    'inline-block size-2 rounded-full',
                    data.running ? 'bg-pitch-600 motion-safe:animate-kb-pulse' : 'bg-destructive',
                  )}
                  aria-hidden
                />
                {data.running ? 'Running' : 'Not running'}
              </Badge>
            </CardHeader>
            <CardContent>
              {stale && data.running ? (
                <Alert variant="warning" className="mb-3">
                  The simulator heartbeat is {Math.round(heartbeatAge ?? 0)} seconds old. The process may be paused or
                  restarting.
                </Alert>
              ) : null}
              <dl className="divide-y divide-border">
                <KeyValue label="Match ID">
                  <Link href="/matches/demo" className="font-mono text-xs text-accent hover:underline">
                    demo
                  </Link>
                </KeyValue>
                <KeyValue label="Match status">
                  <span className="capitalize">{data.matchStatus.replace('_', ' ')}</span>
                </KeyValue>
                <KeyValue label="Desired state">
                  <Badge variant={data.desiredState === 'RUNNING' ? 'accent' : 'warning'} className="normal-case">
                    {data.desiredState.toLowerCase()}
                  </Badge>
                </KeyValue>
                <KeyValue label="Pause control">
                  {data.pauseAllowed ? 'Allowed in this environment' : 'Disabled — always-live protection'}
                </KeyValue>
                <KeyValue label="Target delivery interval">{data.intervalMs} ms (max allowed 3000 ms)</KeyValue>
                <KeyValue label="Leader instance">
                  <span className="font-mono text-xs">
                    {data.instanceId ?? 'None — no leader holds the advisory lock'}
                  </span>
                </KeyValue>
                <KeyValue label="Last heartbeat">
                  {data.heartbeatAt
                    ? `${relativeSeconds(data.heartbeatAt, now)} · ${formatClock(data.heartbeatAt)}`
                    : 'Never'}
                </KeyValue>
                <KeyValue label="Server time">{formatClock(data.serverTime)}</KeyValue>
              </dl>
            </CardContent>
          </Card>

          <Card>
            <CardHeader>
              <CardTitle>Current delivery stream</CardTitle>
              <CardDescription>State of the running cycle as stored in PostgreSQL.</CardDescription>
            </CardHeader>
            <CardContent>
              <dl className="divide-y divide-border">
                <KeyValue label="Match cycle">
                  {data.current.cycleNumber !== null ? `Cycle ${data.current.cycleNumber}` : 'No cycle yet'}
                  {data.current.cycleId ? (
                    <span className="ml-2 font-mono text-[11px] text-muted-foreground">{data.current.cycleId}</span>
                  ) : null}
                </KeyValue>
                <KeyValue label="Current innings">{data.current.inningsNumber ?? '—'}</KeyValue>
                <KeyValue label="Current sequence number">#{data.current.lastSeq}</KeyValue>
                <KeyValue label="Last delivery">
                  {data.current.lastBallAt
                    ? `${relativeSeconds(data.current.lastBallAt, now)} · ${formatUptime(Math.max(0, Math.round((now - new Date(data.current.lastBallAt).getTime()) / 1000)))} ago`
                    : 'No deliveries yet'}
                </KeyValue>
              </dl>
            </CardContent>
          </Card>
        </div>

        <div className="space-y-4">
          <Card>
            <CardHeader>
              <CardTitle className="flex items-center gap-2">
                <Zap className="size-4 text-accent" aria-hidden /> Manual simulation
              </CardTitle>
              <CardDescription>
                Simulate exactly one delivery for the demo match. This uses the same concurrency-safe engine as the
                background simulator and is safe while the simulator is running — an advisory lock serialises
                deliveries.
              </CardDescription>
            </CardHeader>
            <CardContent>
              <Button accent className="w-full" onClick={() => void simulateNow()} disabled={busy !== null}>
                {busy === 'simulate' ? <Loader2 className="animate-spin" aria-hidden /> : <Zap aria-hidden />}
                {busy === 'simulate' ? 'Simulating delivery…' : 'Simulate one delivery'}
              </Button>
              {lastStep ? (
                <div className="mt-4 rounded-lg border border-border bg-surface p-3.5" aria-live="polite">
                  <div className="flex items-center justify-between gap-2">
                    <p className="font-display text-lg font-bold leading-none">{ballHeadline(lastStep.ball)}</p>
                    <Badge variant="accent" className="normal-case">
                      seq #{lastStep.seq}
                    </Badge>
                  </div>
                  <p className="mt-1.5 text-sm text-muted-foreground">
                    {lastStep.ball.over}.{lastStep.ball.ballInOver} · {lastStep.ball.totalRuns}{' '}
                    {lastStep.ball.totalRuns === 1 ? 'run' : 'runs'} · {lastStep.ball.score.runs}/
                    {lastStep.ball.score.wickets} after {lastStep.ball.score.overs} overs
                  </p>
                  <p className="mt-1 text-xs text-muted-foreground">
                    Cycle {lastStep.cycleNumber} · innings {lastStep.inningsNumber} · status{' '}
                    {lastStep.matchStatus.replace('_', ' ')}
                    {lastStep.idempotent ? ' · replayed idempotently' : ''}
                  </p>
                  {lastStep.events.length > 0 ? (
                    <ul className="mt-2 space-y-1 border-t border-border pt-2 text-xs text-muted-foreground">
                      {lastStep.events.map((event, index) => (
                        <li key={`${event.type}-${index}`}>
                          <span className="font-semibold text-foreground">{event.title}</span> — {event.description}
                        </li>
                      ))}
                    </ul>
                  ) : null}
                  {lastStep.result ? (
                    <p className="mt-2 text-xs font-semibold text-accent">{lastStep.result.summary}</p>
                  ) : null}
                </div>
              ) : null}
            </CardContent>
          </Card>

          <Card>
            <CardHeader>
              <CardTitle>Background simulator controls</CardTitle>
              <CardDescription>
                Pausing stops automatic deliveries only. It never affects the public API and is disabled in production
                so the public demo always stays live.
              </CardDescription>
            </CardHeader>
            <CardContent className="space-y-3">
              {!data.pauseAllowed ? (
                <Alert variant="warning" className="flex items-start gap-2">
                  <AlertTriangle className="mt-0.5 size-4 shrink-0" aria-hidden />
                  <span>
                    Pause is disabled in this environment (ALLOW_SIMULATOR_PAUSE is not enabled). The demo match stays
                    always live.
                  </span>
                </Alert>
              ) : null}
              <div className="grid grid-cols-2 gap-2">
                <Button
                  variant="outline"
                  onClick={() => void setSimulatorState('pause')}
                  disabled={busy !== null || !data.pauseAllowed || data.desiredState === 'PAUSED'}
                >
                  {busy === 'pause' ? <Loader2 className="animate-spin" aria-hidden /> : <Pause aria-hidden />}
                  Pause
                </Button>
                <Button
                  accent
                  onClick={() => void setSimulatorState('start')}
                  disabled={busy !== null || data.desiredState === 'RUNNING'}
                >
                  {busy === 'start' ? <Loader2 className="animate-spin" aria-hidden /> : <Play aria-hidden />}
                  Resume
                </Button>
              </div>
              <p className="text-xs leading-relaxed text-muted-foreground">
                Simulator pause/start actions are written to the audit log with your admin account. The always-live demo
                resumes automatically when the desired state is “running”.
              </p>
              <Link href="/admin/audit-logs" className="inline-flex text-xs font-semibold text-accent hover:underline">
                View audit logs
              </Link>
            </CardContent>
          </Card>
        </div>
      </div>
    </div>
  );
}
