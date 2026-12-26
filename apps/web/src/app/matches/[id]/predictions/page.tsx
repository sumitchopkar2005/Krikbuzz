'use client';

import { useParams } from 'next/navigation';
import * as React from 'react';
import { Card, CardContent, CardHeader, CardTitle } from '@/components/ui/card';
import { Button } from '@/components/ui/button';
import { apiFetch } from '@/lib/api';
import { useAuthStore } from '@/lib/auth-store';

export default function PredictionsPage() {
  const params = useParams<{ id: string }>();
  const id = typeof params.id === 'string' ? decodeURIComponent(params.id) : '';
  const token = useAuthStore((s) => s.token);
  const [innings, setInnings] = React.useState(1);
  const [over, setOver] = React.useState(1);
  const [bucket, setBucket] = React.useState<'0-5' | '6-10' | '11+'>('6-10');
  const [result, setResult] = React.useState<any>(null);
  const [error, setError] = React.useState<string | null>(null);
  const [leaderboard, setLeaderboard] = React.useState<any>(null);

  const loadLeaderboard = React.useCallback(async () => {
    try {
      const data = await apiFetch<any>(`/api/matches/${encodeURIComponent(id)}/leaderboard`);
      setLeaderboard(data);
    } catch (e: any) {
      setError(e?.message ?? 'Failed');
    }
  }, [id]);

  React.useEffect(() => { void loadLeaderboard(); }, [loadLeaderboard]);

  async function submit() {
    setError(null);
    try {
      const data = await apiFetch<any>(`/api/matches/${encodeURIComponent(id)}/predictions`, {
        method: 'POST',
        body: { innings, over, bucket },
      });
      setResult(data);
      await loadLeaderboard();
    } catch (e: any) {
      setError(e?.message ?? 'Failed');
    }
  }

  return (
    <div className="space-y-4">
      <Card>
        <CardHeader><CardTitle>Predict next over</CardTitle></CardHeader>
        <CardContent className="space-y-3">
          <div className="flex flex-wrap gap-2">
            <label className="text-sm">Innings
              <input type="number" min={1} max={2} value={innings} onChange={(e)=>setInnings(Number(e.target.value))} className="ml-2 w-16 rounded border px-2 py-1" />
            </label>
            <label className="text-sm">Over
              <input type="number" min={1} max={50} value={over} onChange={(e)=>setOver(Number(e.target.value))} className="ml-2 w-16 rounded border px-2 py-1" />
            </label>
          </div>
          <div className="flex gap-2">
            {(['0-5','6-10','11+'] as const).map((b) => (
              <Button key={b} variant={bucket===b?'default':'outline'} onClick={()=>setBucket(b)}>{b} runs</Button>
            ))}
          </div>
          <Button onClick={submit} disabled={!token}>Submit prediction</Button>
          {!token ? <p className="text-xs text-muted-foreground">Sign in to predict.</p> : null}
          {result ? <p className="text-sm">Accepted: {result.bucket} for over {result.over}</p> : null}
          {error ? <p className="text-sm text-red-500">{error}</p> : null}
        </CardContent>
      </Card>
      <Card>
        <CardHeader><CardTitle>Leaderboard</CardTitle></CardHeader>
        <CardContent>
          {leaderboard?.entries?.length ? (
            <ol className="space-y-1 text-sm">
              {leaderboard.entries.map((e: any) => (
                <li key={e.userId} className="flex justify-between">
                  <span>#{e.rank} {e.displayName}</span>
                  <span>{e.totalPoints} pts · {e.accuracy}%</span>
                </li>
              ))}
            </ol>
          ) : (
            <p className="text-sm text-muted-foreground">No settled predictions yet.</p>
          )}
        </CardContent>
      </Card>
    </div>
  );
}
