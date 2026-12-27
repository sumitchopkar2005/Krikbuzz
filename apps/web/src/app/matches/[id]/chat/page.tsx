'use client';

import { useParams } from 'next/navigation';
import * as React from 'react';
import { Card, CardContent, CardHeader, CardTitle } from '@/components/ui/card';
import { Button } from '@/components/ui/button';
import { Input } from '@/components/ui/input';
import { apiFetch } from '@/lib/api';
import { useAuthStore } from '@/lib/auth-store';
import { subscribeToMatch } from '@/lib/ws-client';

export default function ChatPage() {
  const params = useParams<{ id: string }>();
  const id = typeof params.id === 'string' ? decodeURIComponent(params.id) : '';
  const token = useAuthStore((s) => s.token);
  const [text, setText] = React.useState('');
  const [messages, setMessages] = React.useState<any[]>([]);
  const [listening, setListening] = React.useState(false);
  const [error, setError] = React.useState<string | null>(null);

  const load = React.useCallback(async () => {
    try {
      const data = await apiFetch<any>(`/api/matches/${encodeURIComponent(id)}/chat?limit=50`);
      setMessages(data.messages ?? []);
    } catch (e: any) { setError(e?.message ?? 'Failed'); }
  }, [id]);

  React.useEffect(() => {
    void load();
    const unsubscribe = subscribeToMatch(id, (event) => {
      if (event.type === 'chat' && event.messageId) {
        setMessages((prev) => {
          if (prev.some((m) => m.id === event.messageId)) return prev;
          return [...prev.slice(-99), { id: event.messageId, userId: event.userId, displayName: event.displayName, text: event.text, timestamp: event.timestamp }];
        });
      }
    });
    return unsubscribe;
  }, [id, load]);

  const [reported, setReported] = React.useState<string[]>([]);
  async function report(messageId: string) {
    try {
      await apiFetch('/api/matches/' + encodeURIComponent(id) + '/chat/' + encodeURIComponent(messageId) + '/report', {method:'POST',body:{}});
      setReported(prev => [...prev.slice(-99), messageId]);
    } catch { setError('Could not report this message. Please try again.'); }
  }

  async function send() {
    if (!text.trim()) return;
    setError(null);
    try {
      await apiFetch<any>(`/api/matches/${encodeURIComponent(id)}/chat`, { method: 'POST', body: { text } });
      setText('');
      await load();
    } catch (e: any) { setError(e?.message ?? 'Failed'); }
  }

  return (
    <div className="space-y-4">
      <Card>
        <CardHeader><CardTitle>Match chat</CardTitle></CardHeader>
        <CardContent>
          <div className="h-72 overflow-y-auto space-y-2 border rounded p-2">
            {messages.map((m) => (
              <div key={m.id} className="text-sm">
                <span className="font-semibold">{m.displayName}: </span>
                <span className="break-words">{m.text}</span>
                {token && <button className="ml-3 text-xs underline" disabled={reported.includes(m.id)}
                  onClick={() => void report(m.id)}>{reported.includes(m.id) ? 'Reported' : 'Report'}</button>}
              </div>
            ))}
          </div>
          <div className="mt-3 flex gap-2">
            <Input aria-label="Chat message" maxLength={500} value={text} onChange={(e)=>setText(e.target.value)} placeholder="Say something..." />
            <Button
              type="button"
              aria-label={listening ? 'Listening for your message' : 'Dictate chat message'}
              title="Dictate chat message"
              onClick={() => {
                const SR = (window as any).SpeechRecognition || (window as any).webkitSpeechRecognition;
                if (!SR) return;
                const r = new SR();
                r.onresult = (e: any) => setText(e.results[0][0].transcript);
                r.onend = () => setListening(false);
                setListening(true);
                r.start();
              }}
              disabled={listening}
            >
              🎤
            </Button>
            <Button onClick={send} disabled={!token}>Send</Button>
          </div>
          {error ? <p className="mt-2 text-sm text-red-500">{error}</p> : null}
        </CardContent>
      </Card>
    </div>
  );
}
