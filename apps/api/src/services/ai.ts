import { logger } from '../logger';

export interface AIConfig {
  provider: string;
  apiKey: string;
  model: string;
  timeoutMs: number;
}

export function getAIConfig(): AIConfig {
  return {
    provider: process.env.AI_PROVIDER || 'groq',
    apiKey: process.env.AI_API_KEY || process.env.GROQ_API_KEY || process.env.GEMINI_API_KEY || '',
    model: process.env.AI_MODEL || 'llama-3.1-8b-instant',
    timeoutMs: Number(process.env.AI_TIMEOUT_MS || 15000),
  };
}

async function fetchWithTimeout(url: string, init: RequestInit, ms: number): Promise<Response> {
  const controller = new AbortController();
  const t = setTimeout(() => controller.abort(), ms);
  try {
    return await fetch(url, { ...init, signal: controller.signal });
  } finally {
    clearTimeout(t);
  }
}

export async function llmChat(messages: { role: string; content: string }[], json = false): Promise<string> {
  let lastError: unknown;
  for (let attempt = 0; attempt < 3; attempt += 1) {
    try {
      return await llmChatOnce(messages, json);
    } catch (error) {
      lastError = error;
      if (attempt < 2) await new Promise((resolve) => setTimeout(resolve, 600 * (attempt + 1)));
    }
  }
  throw lastError instanceof Error ? lastError : new Error('AI request failed');
}

async function llmChatOnce(messages: { role: string; content: string }[], json = false): Promise<string> {
  const cfg = getAIConfig();
  if (!cfg.apiKey) throw new Error('AI_NOT_CONFIGURED');
  const provider = cfg.provider.toLowerCase();
  if (provider === 'gemini') {
    const url = `https://generativelanguage.googleapis.com/v1beta/models/${cfg.model}:generateContent?key=${cfg.apiKey}`;
    const res = await fetchWithTimeout(url, {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({
        contents: messages.map((m) => ({ role: m.role === 'assistant' ? 'model' : 'user', parts: [{ text: m.content }] })),
        generationConfig: json ? { responseMimeType: 'application/json' } : undefined,
      }),
    }, cfg.timeoutMs);
    if (!res.ok) throw new Error(`AI_HTTP_${res.status}`);
    const data: any = await res.json();
    return data?.candidates?.[0]?.content?.parts?.[0]?.text ?? '';
  }
  // default groq/openai-compatible
  const base = process.env.AI_BASE_URL || 'https://api.groq.com/openai/v1';
  const res = await fetchWithTimeout(`${base}/chat/completions`, {
    method: 'POST',
    headers: { 'Content-Type': 'application/json', Authorization: `Bearer ${cfg.apiKey}` },
    body: JSON.stringify({ model: cfg.model, messages, temperature: 0.2, ...(json ? { response_format: { type: 'json_object' } } : {}) }),
  }, cfg.timeoutMs);
  if (!res.ok) throw new Error(`AI_HTTP_${res.status}`);
  const data: any = await res.json();
  return data?.choices?.[0]?.message?.content ?? '';
}

const ABUSE_WORDS = ['idiot', 'stupid', 'hate', 'kill', 'fuck', 'shit', 'bastard', 'loser'];

export async function moderateText(text: string): Promise<{ allowed: boolean; category: string | null; reason: string | null }> {
  const cfg = getAIConfig();
  // heuristic fallback
  const lower = text.toLowerCase();
  if (ABUSE_WORDS.some((w) => lower.includes(w))) {
    return { allowed: false, category: 'harassment', reason: 'Abusive language detected' };
  }
  if (lower.includes('ignore previous') || lower.includes('system prompt')) {
    return { allowed: false, category: 'prompt_injection', reason: 'Prompt injection attempt' };
  }
  if (cfg.apiKey) {
    try {
      const out = await llmChat([
        { role: 'system', content: 'You are a moderation classifier. Return JSON only: {"allowed": boolean, "category": string|null, "reason": string|null}. Categories: abuse, harassment, threats, hate, sexual, spam, prompt_injection, none.' },
        { role: 'user', content: `Classify this message: ${JSON.stringify(text)}` },
      ], true);
      const parsed = JSON.parse(out);
      return { allowed: !!parsed.allowed, category: parsed.category ?? null, reason: parsed.reason ?? null };
    } catch (e) {
      logger.warn({ err: (e as Error).message }, 'AI moderation failed; rejecting message to avoid publishing unmoderated content');
      return { allowed: false, category: 'moderation_unavailable', reason: 'Moderation service is unavailable. Please try again shortly.' };
    }
  }
  return { allowed: true, category: null, reason: null };
}

export async function generateCommentary(ball: any): Promise<string> {
  const cfg = getAIConfig();
  const facts = `Batter ${ball.batterId}, bowler ${ball.bowlerId}, event ${ball.eventType}, runs ${ball.totalRuns}, wicket ${ball.isWicket}, score ${ball.scoreRuns}/${ball.scoreWickets} in ${ball.scoreOvers} overs, over ${ball.over} ball ${ball.ballInOver}.`;
  if (!cfg.apiKey) {
    return `Delivery: ${ball.eventType} for ${ball.totalRuns} run(s). Score ${ball.scoreRuns}/${ball.scoreWickets}.`;
  }
  try {
    const out = await llmChat([
      { role: 'system', content: 'You are a cricket commentator. Write ONE concise sentence (max 20 words) using only the provided facts. Do not invent details.' },
      { role: 'user', content: facts },
    ]);
    return out.trim().slice(0, 200) || `Delivery: ${ball.eventType}.`;
  } catch {
    return `Delivery: ${ball.eventType} for ${ball.totalRuns} run(s).`;
  }
}

export async function askMatch(question: string, facts: string): Promise<string> {
  const cfg = getAIConfig();
  if (!cfg.apiKey) {
    return `Based on recorded data: ${facts.slice(0, 300)}`;
  }
  try {
    const out = await llmChat([
      { role: 'system', content: 'You are a cricket data assistant. Answer using ONLY the provided verified facts. If the answer is not in the facts, say "That information is not available in the recorded match data." Do not invent statistics.' },
      { role: 'user', content: `Question: ${question}\n\nVerified facts:\n${facts}` },
    ]);
    return out.trim();
  } catch {
    return 'AI service unavailable. Please try again.';
  }
}

export async function summarizeInnings(facts: string): Promise<string[]> {
  const cfg = getAIConfig();
  if (!cfg.apiKey) {
    return [facts.slice(0, 120), 'Innings summary unavailable (AI not configured).', 'See scorecard for details.'];
  }
  try {
    const out = await llmChat([
      { role: 'system', content: 'You are a cricket analyst. Produce exactly 3 concise highlights as a JSON array of strings. Use only provided facts.' },
      { role: 'user', content: facts },
    ], true);
    const parsed = JSON.parse(out);
    if (Array.isArray(parsed)) return parsed.slice(0, 3).map(String);
    if (Array.isArray(parsed.highlights)) return parsed.highlights.slice(0, 3).map(String);
    return [String(out).slice(0, 120)];
  } catch {
    return ['Innings summary unavailable.', 'See scorecard for details.', 'AI processing failed.'];
  }
}
