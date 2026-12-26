'use client';

import { Activity, Database, Radio, RefreshCw, Server } from 'lucide-react';
import { Button } from '@/components/ui/button';
import { Card, CardContent, CardHeader, CardTitle } from '@/components/ui/card';
import { ErrorState, Skeleton } from '@/components/ui/feedback';
import { AdminPageHeader, AdminStat, HealthPill, KeyValue } from '@/components/admin/admin-ui';
import { errorMessage } from '@/lib/api';
import { useNow } from '@/lib/live-feed';
import { useSystemHealthQuery } from '@/lib/api-hooks';
import { cn, formatUptime, relativeSeconds } from '@/lib/utils';

export default function AdminSystemPage() {
  const { data, isLoading, isError, error, refetch, isFetching, dataUpdatedAt } = useSystemHealthQuery();
  const now = useNow(1000);

  if (isLoading && !data) {
    return (
      <div className="space-y-4" aria-busy="true" aria-label="Loading system health">
        <Skeleton className="h-9 w-48" />
        <div className="grid grid-cols-2 gap-3 lg:grid-cols-4">
          {Array.from({ length: 4 }).map((_, index) => (
            <Skeleton key={index} className="h-28" />
          ))}
        </div>
        <div className="grid grid-cols-1 gap-4 lg:grid-cols-2">
          <Skeleton className="h-64" />
          <Skeleton className="h-64" />
        </div>
      </div>
    );
  }

  if (isError && !data) {
    return (
      <ErrorState
        title="We could not load system health"
        message={errorMessage(error)}
        onRetry={() => void refetch()}
      />
    );
  }
  if (!data) return null;

  return (
    <div className="space-y-5">
      <AdminPageHeader
        title="System health"
        description="Connectivity and runtime checks for PostgreSQL, Redis and the simulator. Refreshes automatically every 10 seconds."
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

      <div
        className={cn(
          'flex flex-wrap items-center justify-between gap-3 rounded-lg border px-4 py-3',
          data.status === 'ok'
            ? 'border-pitch-300/60 bg-pitch-50 dark:border-pitch-500/30 dark:bg-pitch-500/10'
            : 'border-amber-300 bg-amber-50 dark:border-amber-500/30 dark:bg-amber-500/10',
        )}
      >
        <div className="flex items-center gap-3">
          <span
            className={cn(
              'flex size-9 items-center justify-center rounded-full',
              data.status === 'ok' ? 'bg-pitch-600 text-white' : 'bg-amber-500 text-white',
            )}
          >
            <Server className="size-4" aria-hidden />
          </span>
          <div>
            <p className="font-display text-lg font-bold leading-tight">
              {data.status === 'ok' ? 'All systems operational' : 'One or more systems are degraded'}
            </p>
            <p className="text-xs text-muted-foreground">
              Snapshot at {new Date(data.timestamp).toISOString().slice(11, 19)} UTC · API {data.version}
            </p>
          </div>
        </div>
        <HealthPill ok={data.status === 'ok'} okLabel="Status: ok" failLabel="Status: degraded" />
      </div>

      <div className="grid grid-cols-2 gap-3 lg:grid-cols-4">
        <AdminStat
          label="API uptime"
          value={formatUptime(data.uptimeSeconds)}
          hint={`Node ${data.node}`}
          icon={<Server className="size-4" />}
        />
        <AdminStat
          label="PostgreSQL"
          value={data.database.ok ? 'Online' : 'Down'}
          hint={
            data.database.latencyMs !== null
              ? `${data.database.latencyMs} ms query latency`
              : (data.database.error ?? 'No latency recorded')
          }
          icon={<Database className="size-4" />}
          accent={data.database.ok}
        />
        <AdminStat
          label="Redis"
          value={!data.redis.enabled ? 'Disabled' : data.redis.ok ? 'Online' : 'Down'}
          hint={
            data.redis.latencyMs !== null
              ? `${data.redis.latencyMs} ms ping`
              : (data.redis.error ??
                (data.redis.enabled ? 'No latency recorded' : 'Pub/Sub publishing disabled by config'))
          }
          icon={<Activity className="size-4" />}
          accent={data.redis.enabled && data.redis.ok}
        />
        <AdminStat
          label="Simulator"
          value={data.simulator.running ? 'Running' : 'Stopped'}
          hint={
            data.simulator.heartbeatAt
              ? `Heartbeat ${relativeSeconds(data.simulator.heartbeatAt, now)}`
              : 'No heartbeat recorded'
          }
          icon={<Radio className="size-4" />}
          accent={data.simulator.running}
        />
      </div>

      <div className="grid grid-cols-1 gap-4 lg:grid-cols-2">
        <Card>
          <CardHeader className="flex-row items-center justify-between pb-2">
            <CardTitle className="flex items-center gap-2">
              <Database className="size-4 text-accent" aria-hidden /> PostgreSQL connectivity
            </CardTitle>
            <HealthPill ok={data.database.ok} />
          </CardHeader>
          <CardContent>
            <dl className="divide-y divide-border">
              <KeyValue label="Reachable">{data.database.ok ? 'Yes' : 'No'}</KeyValue>
              <KeyValue label="Query latency">
                {data.database.latencyMs !== null ? `${data.database.latencyMs} ms` : '—'}
              </KeyValue>
              {data.database.error ? <KeyValue label="Error">{data.database.error}</KeyValue> : null}
              <KeyValue label="Role">Source of truth for matches, deliveries, users and audit logs</KeyValue>
            </dl>
          </CardContent>
        </Card>

        <Card>
          <CardHeader className="flex-row items-center justify-between pb-2">
            <CardTitle className="flex items-center gap-2">
              <Activity className="size-4 text-accent" aria-hidden /> Redis connectivity
            </CardTitle>
            <HealthPill
              ok={data.redis.enabled ? data.redis.ok : true}
              okLabel={data.redis.enabled ? 'Operational' : 'Disabled'}
              failLabel="Unavailable"
            />
          </CardHeader>
          <CardContent>
            <dl className="divide-y divide-border">
              <KeyValue label="Enabled in this environment">{data.redis.enabled ? 'Yes' : 'No'}</KeyValue>
              <KeyValue label="Reachable">{data.redis.ok ? 'Yes' : 'No'}</KeyValue>
              <KeyValue label="Ping latency">
                {data.redis.latencyMs !== null ? `${data.redis.latencyMs} ms` : '—'}
              </KeyValue>
              {data.redis.error ? <KeyValue label="Error">{data.redis.error}</KeyValue> : null}
              <KeyValue label="Role">
                Event fan-out for Phase 2 WebSockets (outbox events are persisted in PostgreSQL first)
              </KeyValue>
            </dl>
          </CardContent>
        </Card>

        <Card>
          <CardHeader className="flex-row items-center justify-between pb-2">
            <CardTitle className="flex items-center gap-2">
              <Radio className="size-4 text-accent" aria-hidden /> Simulator heartbeat
            </CardTitle>
            <HealthPill ok={data.simulator.running} okLabel="Running" failLabel="Not running" />
          </CardHeader>
          <CardContent>
            <dl className="divide-y divide-border">
              <KeyValue label="Running">{data.simulator.running ? 'Yes' : 'No'}</KeyValue>
              <KeyValue label="Heartbeat">
                {data.simulator.heartbeatAt ? `${relativeSeconds(data.simulator.heartbeatAt, now)}` : 'Never'}
              </KeyValue>
              <KeyValue label="Last delivery">
                {data.simulator.lastBallAt ? relativeSeconds(data.simulator.lastBallAt, now) : 'No deliveries yet'}
              </KeyValue>
              <KeyValue label="Last sequence number">
                {data.simulator.lastSeq !== null ? `#${data.simulator.lastSeq}` : '—'}
              </KeyValue>
            </dl>
          </CardContent>
        </Card>

        <Card>
          <CardHeader className="pb-2">
            <CardTitle>Runtime &amp; endpoints</CardTitle>
          </CardHeader>
          <CardContent>
            <dl className="divide-y divide-border">
              <KeyValue label="API version">{data.version}</KeyValue>
              <KeyValue label="Node.js">{data.node}</KeyValue>
              <KeyValue label="Uptime">{formatUptime(data.uptimeSeconds)}</KeyValue>
              <KeyValue label="Liveness">
                <code className="text-xs">GET /api/health</code>
              </KeyValue>
              <KeyValue label="Readiness">
                <code className="text-xs">GET /api/ready</code>
              </KeyValue>
            </dl>
            <p className="mt-2 text-xs leading-relaxed text-muted-foreground">
              Liveness always returns <code>{'{ status: "ok" }'}</code>. Readiness checks PostgreSQL (and Redis when
              enabled) and is used by container orchestration.
            </p>
          </CardContent>
        </Card>
      </div>
    </div>
  );
}
