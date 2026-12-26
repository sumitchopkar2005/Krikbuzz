'use client';

import Link from 'next/link';
import { Activity, ArrowRight, Database, Layers, Radio, RefreshCw, Server, Users } from 'lucide-react';
import { Badge } from '@/components/ui/badge';
import { Button } from '@/components/ui/button';
import { Card, CardContent, CardHeader, CardTitle } from '@/components/ui/card';
import { ErrorState, Skeleton } from '@/components/ui/feedback';
import { AdminPageHeader, AdminStat, HealthPill, KeyValue } from '@/components/admin/admin-ui';
import { errorMessage } from '@/lib/api';
import { useAdminDashboardQuery } from '@/lib/api-hooks';
import { useNow } from '@/lib/live-feed';
import { cn, formatClock, relativeSeconds } from '@/lib/utils';

export default function AdminOverviewPage() {
  const { data, isLoading, isError, error, refetch, isFetching, dataUpdatedAt } = useAdminDashboardQuery();
  const now = useNow(1000);

  if (isLoading && !data) {
    return (
      <div className="space-y-4" aria-busy="true" aria-label="Loading admin overview">
        <Skeleton className="h-9 w-48" />
        <div className="grid grid-cols-2 gap-3 lg:grid-cols-4">
          {Array.from({ length: 4 }).map((_, index) => (
            <Skeleton key={index} className="h-28" />
          ))}
        </div>
        <div className="grid grid-cols-1 gap-4 lg:grid-cols-2">
          <Skeleton className="h-72" />
          <Skeleton className="h-72" />
        </div>
      </div>
    );
  }

  if (isError && !data) {
    return (
      <ErrorState
        title="We could not load the admin overview"
        message={errorMessage(error)}
        onRetry={() => void refetch()}
      />
    );
  }
  if (!data) return null;

  const simulator = data.simulator;
  const system = data.system;

  return (
    <div className="space-y-5">
      <AdminPageHeader
        title="Overview"
        description="Live metrics from the database, Redis and simulator. Refreshes automatically every 10 seconds."
        actions={
          <>
            <span className="text-xs text-muted-foreground">
              Updated {relativeSeconds(new Date(dataUpdatedAt || Date.now()).toISOString(), now)}
            </span>
            <Button variant="outline" size="sm" onClick={() => void refetch()} disabled={isFetching}>
              <RefreshCw className={cn(isFetching && 'animate-spin')} aria-hidden />
              {isFetching ? 'Refreshing…' : 'Refresh'}
            </Button>
          </>
        }
      />

      <div className="grid grid-cols-2 gap-3 lg:grid-cols-4">
        <AdminStat
          label="Users"
          value={data.users.total}
          hint={`${data.users.admins} admin${data.users.admins === 1 ? '' : 's'} · ${data.users.fans} fan${data.users.fans === 1 ? '' : 's'} · +${data.users.newLast7Days} in 7 days`}
          icon={<Users className="size-4" />}
        />
        <AdminStat
          label="Deliveries saved"
          value={data.deliveries.total}
          hint={`${data.deliveries.today} today (UTC) · ${data.deliveries.cycles} match cycle${data.deliveries.cycles === 1 ? '' : 's'}`}
          icon={<Layers className="size-4" />}
        />
        <AdminStat
          label="Matches"
          value={data.matches.total}
          hint={`${data.matches.live} live · ${data.matches.upcoming} upcoming · ${data.matches.completed} completed`}
          icon={<Activity className="size-4" />}
        />
        <AdminStat
          label="Teams & players"
          value={`${data.teams} / ${data.players}`}
          hint="Synthetic franchises and registered players"
          icon={<Users className="size-4" />}
        />
      </div>

      <div className="grid grid-cols-1 gap-4 lg:grid-cols-2">
        <Card>
          <CardHeader className="flex-row items-center justify-between pb-2">
            <CardTitle className="flex items-center gap-2">
              <Radio className="size-4 text-accent" aria-hidden /> Simulator
            </CardTitle>
            <Badge variant={simulator.running ? 'accent' : 'destructive'} className="gap-1.5">
              <span
                className={cn(
                  'inline-block size-2 rounded-full',
                  simulator.running ? 'bg-pitch-600 motion-safe:animate-kb-pulse' : 'bg-destructive',
                )}
                aria-hidden
              />
              {simulator.running ? 'Running' : 'Not running'}
            </Badge>
          </CardHeader>
          <CardContent>
            <dl className="divide-y divide-border">
              <KeyValue label="Demo match status">
                <span className="capitalize">{simulator.matchStatus.replace('_', ' ')}</span>
              </KeyValue>
              <KeyValue label="Desired state">
                <span className="capitalize">{simulator.desiredState.toLowerCase()}</span> · pause{' '}
                {simulator.pauseAllowed ? 'allowed in this environment' : 'locked'}
              </KeyValue>
              <KeyValue label="Simulator instance">
                <span className="font-mono text-xs">{simulator.instanceId ?? 'None — no leader holds the lock'}</span>
              </KeyValue>
              <KeyValue label="Last heartbeat">
                {simulator.heartbeatAt
                  ? `${relativeSeconds(simulator.heartbeatAt, now)} · ${formatClock(simulator.heartbeatAt)}`
                  : 'Never'}
              </KeyValue>
              <KeyValue label="Current cycle / innings">
                {simulator.current.cycleNumber !== null ? `Cycle ${simulator.current.cycleNumber}` : '—'} · innings{' '}
                {simulator.current.inningsNumber ?? '—'}
              </KeyValue>
              <KeyValue label="Replay sequence">#{simulator.current.lastSeq}</KeyValue>
              <KeyValue label="Last delivery">
                {simulator.current.lastBallAt
                  ? `${relativeSeconds(simulator.current.lastBallAt, now)} · ${formatClock(simulator.current.lastBallAt)}`
                  : 'No deliveries yet'}
              </KeyValue>
              <KeyValue label="Target interval">{simulator.intervalMs} ms</KeyValue>
            </dl>
            <div className="mt-3 flex flex-wrap gap-2">
              <Button asChild variant="outline" size="sm">
                <Link href="/admin/simulator">
                  Simulator controls <ArrowRight aria-hidden />
                </Link>
              </Button>
              <Button asChild variant="ghost" size="sm">
                <Link href="/matches/demo">Open demo match centre</Link>
              </Button>
            </div>
          </CardContent>
        </Card>

        <div className="min-w-0 space-y-4">
          <Card>
            <CardHeader className="flex-row items-center justify-between pb-2">
              <CardTitle className="flex items-center gap-2">
                <Server className="size-4 text-accent" aria-hidden /> System health
              </CardTitle>
              <HealthPill ok={system.status === 'ok'} okLabel="All systems operational" failLabel="Degraded" />
            </CardHeader>
            <CardContent>
              <ul className="divide-y divide-border">
                <li className="flex items-center justify-between gap-3 py-2.5 text-sm">
                  <span className="flex items-center gap-2">
                    <Database className="size-4 text-muted-foreground" aria-hidden /> PostgreSQL
                  </span>
                  <span className="flex items-center gap-2">
                    {system.database.latencyMs !== null ? (
                      <span className="text-xs tabular-nums text-muted-foreground">{system.database.latencyMs} ms</span>
                    ) : null}
                    <HealthPill ok={system.database.ok} />
                  </span>
                </li>
                <li className="flex items-center justify-between gap-3 py-2.5 text-sm">
                  <span className="flex items-center gap-2">
                    <Activity className="size-4 text-muted-foreground" aria-hidden /> Redis
                  </span>
                  <span className="flex items-center gap-2">
                    {system.redis.latencyMs !== null ? (
                      <span className="text-xs tabular-nums text-muted-foreground">{system.redis.latencyMs} ms</span>
                    ) : null}
                    <HealthPill
                      ok={system.redis.enabled ? system.redis.ok : true}
                      okLabel={system.redis.enabled ? 'Operational' : 'Disabled'}
                      failLabel="Unavailable"
                    />
                  </span>
                </li>
              </ul>
              <p className="mt-2 text-xs text-muted-foreground">
                API version {system.version} · Node {system.node} · uptime {Math.floor(system.uptimeSeconds / 60)} min
              </p>
            </CardContent>
          </Card>

          <Card>
            <CardHeader className="flex-row items-center justify-between pb-1">
              <CardTitle>Recent audit activity</CardTitle>
              <Link href="/admin/audit-logs" className="text-xs font-semibold text-accent hover:underline">
                All audit logs
              </Link>
            </CardHeader>
            <CardContent>
              {data.recentAuditLogs.length === 0 ? (
                <p className="py-2 text-sm text-muted-foreground">No administrative actions have been recorded yet.</p>
              ) : (
                <ul className="divide-y divide-border">
                  {data.recentAuditLogs.slice(0, 5).map((log) => (
                    <li key={log.id} className="flex items-start justify-between gap-3 py-2.5">
                      <div className="min-w-0">
                        <p className="truncate text-sm font-semibold">{log.action}</p>
                        <p className="truncate text-xs text-muted-foreground">
                          {log.actorEmail ?? log.actorName ?? 'System'}
                          {log.entityType ? ` · ${log.entityType}${log.entityId ? ` ${log.entityId}` : ''}` : ''}
                        </p>
                      </div>
                      <span className="shrink-0 text-[11px] tabular-nums text-muted-foreground">
                        {formatClock(log.createdAt)}
                      </span>
                    </li>
                  ))}
                </ul>
              )}
            </CardContent>
          </Card>
        </div>
      </div>
    </div>
  );
}
