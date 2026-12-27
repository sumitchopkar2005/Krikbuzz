'use client';

import * as React from 'react';
import { Card, CardContent, CardHeader, CardTitle } from '@/components/ui/card';
import { apiFetch } from '@/lib/api';

export default function AdminMonitoringPage() {
  const [ai, setAi] = React.useState<any>(null);
  const [ws, setWs] = React.useState<any>(null);
  const [analytics, setAnalytics] = React.useState<any>(null);
  const [error, setError] = React.useState<string | null>(null);

  const load = React.useCallback(async () => {
    try {
      const [a, w, an] = await Promise.all([
        apiFetch<any>('/api/admin/ai/metrics'),
        apiFetch<any>('/api/admin/ws/metrics'),
        apiFetch<any>('/api/admin/analytics'),
      ]);
      setAi(a); setWs(w); setAnalytics(an);
      setError(null);
    } catch (e: any) {
      setError(e?.message ?? 'Failed to load monitoring data');
    }
  }, []);

  React.useEffect(() => {
    void load();
    const timer = window.setInterval(() => void load(), 8000);
    return () => window.clearInterval(timer);
  }, [load]);

  return (
    <div className="space-y-4">
      <div>
        <p className="eyebrow">Operations</p>
        <h1 className="mt-1 text-2xl font-bold">AI, worker and WebSocket monitoring</h1>
        <p className="mt-1 text-sm text-muted-foreground">All values come from live backend metrics and queues.</p>
      </div>
      {error ? <p className="text-sm text-red-500">{error}</p> : null}

      <div className="grid grid-cols-1 gap-4 md:grid-cols-2">
        <Card>
          <CardHeader><CardTitle>AI provider</CardTitle></CardHeader>
          <CardContent className="space-y-1 text-sm">
            <p>Provider: <strong>{ai?.provider?.provider ?? '—'}</strong></p>
            <p>Model: <strong>{ai?.provider?.model ?? '—'}</strong></p>
            <p>Configured: <strong>{ai?.provider?.configured ? 'Yes' : 'No (fallback only)'}</strong></p>
            <p>Available: <strong>{ai?.availability?.available ? 'Yes' : `No (${ai?.availability?.reason ?? 'unknown'})`}</strong></p>
            {ai?.availability?.cooldownUntil ? (
              <p>Cooldown until: <strong>{ai.availability.cooldownUntil}</strong> ({ai.availability.cooldownReason})</p>
            ) : null}
            <p>Daily budget: <strong>{ai?.availability?.budgets?.used ?? 0} / {ai?.availability?.budgets?.limit ?? 0}</strong></p>
            {ai?.availability?.budgets?.byFeature ? (
              <p className="text-muted-foreground">
                Ask {ai.availability.budgets.byFeature.ask.used}/{ai.availability.budgets.byFeature.ask.limit} · moderation{' '}
                {ai.availability.budgets.byFeature.moderation.used}/{ai.availability.budgets.byFeature.moderation.limit} · summary{' '}
                {ai.availability.budgets.byFeature.summary.used}/{ai.availability.budgets.byFeature.summary.limit} · commentary{' '}
                {ai.availability.budgets.byFeature.commentary.used}/{ai.availability.budgets.byFeature.commentary.limit}
              </p>
            ) : null}
            <p>LLM commentary: <strong>{ai?.commentary?.llm ?? 0}</strong></p>
            <p>Fallback commentary: <strong>{ai?.commentary?.fallback ?? 0}</strong></p>
            <p>Innings summaries: <strong>{ai?.summaries ?? 0}</strong></p>
          </CardContent>
        </Card>

        <Card>
          <CardHeader><CardTitle>Worker and queues</CardTitle></CardHeader>
          <CardContent className="space-y-1 text-sm">
            <p>Worker online: <strong>{ai?.worker?.online ? 'Yes' : 'No'}</strong></p>
            <p>Last heartbeat: <strong>{ai?.worker?.heartbeatAt ?? '—'}</strong></p>
            <p>Commentary queue: <strong>{JSON.stringify(ai?.queues?.commentary ?? null)}</strong></p>
            <p>Summary queue: <strong>{JSON.stringify(ai?.queues?.summary ?? null)}</strong></p>
            <p>LLM requests: <strong>{ai?.metrics?.llm_requests ?? 0}</strong> · failures: <strong>{ai?.metrics?.llm_failures ?? 0}</strong> · 429s: <strong>{ai?.metrics?.llm_429 ?? 0}</strong></p>
            <p>Budget denials: commentary <strong>{ai?.metrics?.budget_denied_commentary ?? 0}</strong> · ask <strong>{ai?.metrics?.budget_denied_ask ?? 0}</strong> · moderation fallback <strong>{ai?.metrics?.moderation_heuristic_fallback ?? 0}</strong></p>
            <p>Commentary batches: <strong>{ai?.metrics?.llm_commentary_batches ?? 0}</strong> · validation failures: <strong>{ai?.metrics?.summary_validation_failed ?? 0}</strong></p>
            <p>Jobs completed: <strong>{ai?.metrics?.jobs_completed ?? 0}</strong> · failed: <strong>{ai?.metrics?.jobs_failed ?? 0}</strong></p>
          </CardContent>
        </Card>

        <Card>
          <CardHeader><CardTitle>WebSocket connections</CardTitle></CardHeader>
          <CardContent className="space-y-1 text-sm">
            <p>Total connections: <strong>{ws?.totalConnections ?? 0}</strong></p>
            {ws?.matches && Object.keys(ws.matches).length ? (
              Object.entries(ws.matches as Record<string, number>).map(([match, count]) => (
                <p key={match}>Match {match}: <strong>{count}</strong></p>
              ))
            ) : (
              <p className="text-muted-foreground">No active WebSocket connections.</p>
            )}
          </CardContent>
        </Card>

        <Card>
          <CardHeader><CardTitle>Moderation and activity</CardTitle></CardHeader>
          <CardContent className="space-y-1 text-sm">
            <p>Users: <strong>{analytics?.users ?? 0}</strong></p>
            <p>Chat messages: <strong>{analytics?.chatMessages ?? 0}</strong></p>
            <p>Predictions: <strong>{analytics?.predictions?.total ?? 0}</strong> (settled {analytics?.predictions?.settled ?? 0})</p>
            <p>Prediction accuracy: <strong>{analytics?.predictions?.accuracy ?? 0}%</strong></p>
            <p>AI commentary records: <strong>{analytics?.aiCommentary ?? 0}</strong></p>
          </CardContent>
        </Card>
      </div>
      <p className="text-xs text-muted-foreground">Auto-refreshes every 8 seconds.</p>
    </div>
  );
}
