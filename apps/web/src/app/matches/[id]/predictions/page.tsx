'use client';

import { useParams } from 'next/navigation';
import * as React from 'react';
import { Card, CardContent, CardHeader, CardTitle } from '@/components/ui/card';
import { Button } from '@/components/ui/button';
import { apiFetch } from '@/lib/api';
import { useAuthStore } from '@/lib/auth-store';

interface LeaderboardEntry {
  userId: string;
  displayName: string;
  rank: number;
  totalPoints: number;
  accuracy: number;
  correct: number;
  total: number;
}

interface PredictionHistoryItem {
  id: string;
  innings: number;
  over: number;
  bucket: string;
  status: string;
  points: number;
  actualRuns: number | null;
  actualBucket: string | null;
}

export default function PredictionsPage() {
  const params = useParams<{ id: string }>();
  const id = typeof params.id === 'string' ? decodeURIComponent(params.id) : '';
  const token = useAuthStore((s) => s.token);
  const [innings, setInnings] = React.useState(1);
  const [over, setOver] = React.useState(1);
  const [bucket, setBucket] = React.useState<'0-5' | '6-10' | '11+'>('6-10');
  const [result, setResult] = React.useState<{ bucket: string; over: number } | null>(null);
  const [error, setError] = React.useState<string | null>(null);
  const [leaderboard, setLeaderboard] = React.useState<LeaderboardEntry[]>([]);
  const [me, setMe] = React.useState<any>(null);

  const loadBoard = React.useCallback(async () => {
    try {
      const data = await apiFetch<{ entries: LeaderboardEntry[] }>(`/api/matches/${encodeURIComponent(id)}/leaderboard`);
      setLeaderboard(data.entries ?? []);
    } catch (e: any) {
      setError(e?.message ?? 'Failed to load leaderboard');
    }
  }, [id]);

  const loadMe = React.useCallback(async () => {
    if (!token) {
      setMe(null);
      return;
    }
    try {
      setMe(await apiFetch<any>(`/api/matches/${encodeURIComponent(id)}/predictions/me`));
    } catch {
      setMe(null);
    }
  }, [id, token]);

  React.useEffect(() => {
    void loadBoard();
    void loadMe();
    const timer = window.setInterval(() => {
      void loadBoard();
      void loadMe();
    }, 4000);
    return () => window.clearInterval(timer);
  }, [loadBoard, loadMe]);

  async function submit() {
    setError(null);
    try {
      const data = await apiFetch<{ bucket: string; over: number }>(`/api/matches/${encodeURIComponent(id)}/predictions`, {
        method: 'POST',
        body: { innings, over, bucket },
      });
      setResult(data);
      await loadBoard();
      await loadMe();
    } catch (e: any) {
      setError(e?.message ?? 'Failed to submit prediction');
    }
  }

  return (
    <div className="grid grid-cols-1 gap-4 lg:grid-cols-2">
      <Card>
        <CardHeader><CardTitle>Predict next over</CardTitle></CardHeader>
        <CardContent className="space-y-3">
          <div className="flex flex-wrap gap-3">
            <label className="text-sm">Innings
              <input type="number" min={1} max={2} value={innings} onChange={(e) => setInnings(Number(e.target.value))} className="ml-2 w-16 rounded border border-border bg-card px-2 py-1" />
            </label>
            <label className="text-sm">Over
              <input type="number" min={1} max={50} value={over} onChange={(e) => setOver(Number(e.target.value))} className="ml-2 w-16 rounded border border-border bg-card px-2 py-1" />
            </label>
          </div>
          <div className="flex flex-wrap gap-2">
            {(['0-5', '6-10', '11+'] as const).map((b) => (
              <Button key={b} variant={bucket === b ? 'default' : 'outline'} onClick={() => setBucket(b)}>{b} runs</Button>
            ))}
          </div>
          <Button onClick={submit} disabled={!token}>Submit prediction</Button>
          {!token ? <p className="text-xs text-muted-foreground">Sign in to predict. Predictions lock when the over starts.</p> : null}
          {result ? <p className="text-sm text-accent">Accepted: {result.bucket} for over {result.over}</p> : null}
          {error ? <p className="text-sm text-red-500">{error}</p> : null}
          <p className="text-xs text-muted-foreground">Scoring: exact bucket 10 points, adjacent bucket 3 points, otherwise 0.</p>
        </CardContent>
      </Card>

      <Card>
        <CardHeader><CardTitle>Your performance</CardTitle></CardHeader>
        <CardContent>
          {me ? (
            <>
              <div className="grid grid-cols-2 gap-3 sm:grid-cols-4">
                <Stat label="Points" value={String(me.points)} />
                <Stat label="Accuracy" value={`${me.accuracy}%`} />
                <Stat label="Streak" value={String(me.currentStreak)} />
                <Stat label="Rank" value={me.rank ? `#${me.rank}` : '—'} />
              </div>
              <p className="mt-2 text-xs text-muted-foreground">{me.correct} correct of {me.settled} settled · {me.total} total predictions</p>
              <div className="mt-4 max-h-64 overflow-y-auto">
                {me.history?.length ? (
                  <table className="kb-table w-full text-sm">
                    <thead>
                      <tr><th scope="col">Inn</th><th scope="col">Over</th><th scope="col">Pick</th><th scope="col">Actual</th><th scope="col">Result</th><th scope="col" className="text-right">Points</th></tr>
                    </thead>
                    <tbody>
                      {me.history.map((h: PredictionHistoryItem) => (
                        <tr key={h.id}>
                          <td>{h.innings}</td>
                          <td>{h.over}</td>
                          <td>{h.bucket}</td>
                          <td>{h.actualBucket ?? 'pending'}</td>
                          <td>{h.status === 'SETTLED' ? (h.points === 10 ? 'Correct' : h.points === 3 ? 'Near' : 'Missed') : 'Locked'}</td>
                          <td className="text-right">{h.status === 'SETTLED' ? h.points : '—'}</td>
                        </tr>
                      ))}
                    </tbody>
                  </table>
                ) : (
                  <p className="text-sm text-muted-foreground">No predictions yet.</p>
                )}
              </div>
            </>
          ) : (
            <p className="text-sm text-muted-foreground">Sign in and submit a prediction to see your history.</p>
          )}
        </CardContent>
      </Card>

      <Card className="lg:col-span-2">
        <CardHeader><CardTitle>Live leaderboard</CardTitle></CardHeader>
        <CardContent>
          {leaderboard.length ? (
            <ol className="space-y-1.5 text-sm">
              {leaderboard.map((e) => (
                <li key={e.userId} className="flex items-center justify-between gap-3">
                  <span className="font-semibold">#{e.rank} {e.displayName}</span>
                  <span className="text-muted-foreground">{e.totalPoints} pts · {e.accuracy}% accuracy · {e.correct}/{e.total}</span>
                </li>
              ))}
            </ol>
          ) : (
            <p className="text-sm text-muted-foreground">No settled predictions yet. The board updates as overs complete.</p>
          )}
        </CardContent>
      </Card>
    </div>
  );
}

function Stat({ label, value }: { label: string; value: string }) {
  return (
    <div className="rounded-lg border border-border bg-surface px-3 py-2">
      <p className="text-[11px] font-semibold uppercase tracking-wider text-muted-foreground">{label}</p>
      <p className="score-num text-xl font-bold">{value}</p>
    </div>
  );
}
