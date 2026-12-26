'use client';

import { useParams } from 'next/navigation';
import * as React from 'react';
import { Card, CardContent, CardHeader, CardTitle } from '@/components/ui/card';
import { Button } from '@/components/ui/button';
import { Input } from '@/components/ui/input';
import { apiFetch } from '@/lib/api';
import { useAuthStore } from '@/lib/auth-store';

export default function AskPage() {
  const params = useParams<{ id: string }>();
  const id = typeof params.id === 'string' ? decodeURIComponent(params.id) : '';
  const token = useAuthStore((s) => s.token);
  const [q, setQ] = React.useState('');
  const [answer, setAnswer] = React.useState<string | null>(null);
  const [error, setError] = React.useState<string | null>(null);

  async function ask() {
    setError(null);
    try {
      const data = await apiFetch<any>(`/api/matches/${encodeURIComponent(id)}/ask`, { method: 'POST', body: { question: q } });
      setAnswer(data.answer);
    } catch (e: any) { setError(e?.message ?? 'Failed'); }
  }

  return (
    <div className="space-y-4">
      <Card>
        <CardHeader><CardTitle>Ask the match</CardTitle></CardHeader>
        <CardContent className="space-y-3">
          <div className="flex gap-2">
            <Input value={q} onChange={(e)=>setQ(e.target.value)} placeholder="What is the required run rate?" />
            <Button onClick={() => {
              const SR = (window as any).SpeechRecognition || (window as any).webkitSpeechRecognition;
              if (!SR) return;
              const r = new SR();
              r.onresult = (e: any) => setQ(e.results[0][0].transcript);
              r.start();
            }}>🎤</Button>
            <Button onClick={ask} disabled={!token || !q.trim()}>Ask</Button>
          </div>
          {answer ? <Button variant="outline" onClick={() => { const u = new SpeechSynthesisUtterance(answer); window.speechSynthesis.speak(u); }}>Speak answer</Button> : null}
          {answer ? <p className="text-sm whitespace-pre-wrap">{answer}</p> : null}
          {error ? <p className="text-sm text-red-500">{error}</p> : null}
        </CardContent>
      </Card>
    </div>
  );
}
