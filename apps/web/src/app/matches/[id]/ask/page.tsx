'use client';

import { useParams } from 'next/navigation';
import * as React from 'react';
import { Mic, Volume2 } from 'lucide-react';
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
  const [listening, setListening] = React.useState(false);
  const [voiceSupported, setVoiceSupported] = React.useState(true);
  const [speechSupported, setSpeechSupported] = React.useState(true);
  const [notice, setNotice] = React.useState<string | null>(null);
  const [busy, setBusy] = React.useState(false);
  const [aiStatus, setAiStatus] = React.useState<any>(null);

  React.useEffect(() => {
    const w = window as any;
    setVoiceSupported(Boolean(w.SpeechRecognition || w.webkitSpeechRecognition));
    setSpeechSupported(typeof window !== 'undefined' && 'speechSynthesis' in window);
    void apiFetch<any>('/api/ai/status', { auth: false })
      .then((status) => setAiStatus(status))
      .catch(() => undefined);
  }, []);

  function startVoice() {
    const w = window as any;
    const SR = w.SpeechRecognition || w.webkitSpeechRecognition;
    if (!SR) {
      setNotice('Voice input is not supported in this browser. Type your question instead.');
      return;
    }
    const recognition = new SR();
    recognition.lang = 'en-GB';
    recognition.interimResults = false;
    recognition.maxAlternatives = 1;
    recognition.onstart = () => {
      setListening(true);
      setNotice(null);
    };
    recognition.onresult = (event: any) => {
      const transcript = event.results?.[0]?.[0]?.transcript;
      if (transcript) setQ(transcript);
    };
    recognition.onerror = (event: any) => {
      setNotice(event?.error === 'not-allowed' ? 'Microphone permission was denied.' : 'Voice input failed. Type your question instead.');
    };
    recognition.onend = () => setListening(false);
    try {
      recognition.start();
    } catch {
      setListening(false);
      setNotice('Voice input is already active.');
    }
  }

  async function ask() {
    if (!q.trim()) return;
    setError(null);
    setNotice(null);
    setBusy(true);
    try {
      const data = await apiFetch<{ answer: string }>(`/api/matches/${encodeURIComponent(id)}/ask`, {
        method: 'POST',
        body: { question: q.trim() },
      });
      setAnswer(data.answer);
    } catch (e: any) {
      setError(e?.message ?? 'Could not get an answer. Please try again.');
    } finally {
      setBusy(false);
    }
  }

  function speakAnswer() {
    if (!answer || typeof window === 'undefined' || !('speechSynthesis' in window)) return;
    window.speechSynthesis.cancel();
    const utterance = new SpeechSynthesisUtterance(answer);
    utterance.lang = 'en-GB';
    window.speechSynthesis.speak(utterance);
  }

  return (
    <div className="space-y-4">
      <Card>
        <CardHeader>
          <CardTitle>Ask the match</CardTitle>
        </CardHeader>
        <CardContent className="space-y-3">
          <form
            className="flex flex-wrap gap-2"
            onSubmit={(e) => {
              e.preventDefault();
              void ask();
            }}
          >
            <label htmlFor="ask-question" className="sr-only">
              Ask a question about this match
            </label>
            <Input
              id="ask-question"
              className="min-w-0 flex-1 basis-52"
              value={q}
              onChange={(e) => setQ(e.target.value)}
              placeholder="What is the required run rate?"
              maxLength={500}
            />
            <Button
              type="button"
              variant="outline"
              aria-label={listening ? 'Listening for your question' : 'Ask with your voice'}
              title={voiceSupported ? 'Ask with your voice' : 'Voice input is not supported in this browser'}
              onClick={startVoice}
              disabled={listening}
            >
              <Mic className="size-4" aria-hidden />
              <span className="sr-only">Voice input</span>
            </Button>
            <Button type="submit" disabled={!token || !q.trim() || busy}>
              {busy ? 'Asking…' : 'Ask'}
            </Button>
          </form>
          {!token ? (
            <p className="text-sm text-muted-foreground">Sign in to ask the match a question.</p>
          ) : null}
          {aiStatus && !aiStatus.available ? (
            <p className="text-xs text-muted-foreground" role="status">
              AI provider unavailable ({aiStatus.reason === 'cooldown' ? 'quota or rate limit cooldown' : aiStatus.reason === 'budget_exhausted' ? 'daily AI budget reached' : 'not configured'}). Answers may use fallback text or be refused.
            </p>
          ) : null}
          {notice ? (
            <p className="text-sm text-muted-foreground" role="status">
              {notice}
            </p>
          ) : null}
          {answer ? (
            <div className="space-y-2">
              <p className="whitespace-pre-wrap text-sm" aria-live="polite">
                {answer}
              </p>
              {speechSupported ? (
                <Button type="button" variant="outline" size="sm" onClick={speakAnswer}>
                  <Volume2 className="size-4" aria-hidden />
                  Speak answer
                </Button>
              ) : null}
            </div>
          ) : null}
          {error ? (
            <p className="text-sm text-destructive" role="alert">
              {error}
            </p>
          ) : null}
        </CardContent>
      </Card>
    </div>
  );
}
