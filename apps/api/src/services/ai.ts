import { reserveAiCall } from '@krikbuzz/database';
import { logger } from '../logger';
import { redisService } from './redis';

export interface AIConfig {
  provider: string;
  apiKey: string;
  model: string;
  timeoutMs: number;
}

export type AIFeature = 'ask' | 'moderation' | 'commentary' | 'summary';

export interface AIBudgetLimits {
  total: number;
  commentary: number;
  summary: number;
  ask: number;
  moderation: number;
}

export interface AIBudgetUsage {
  limit: number;
  used: number;
  remaining: number;
}

export interface AIStatus {
  provider: string;
  model: string;
  configured: boolean;
  available: boolean;
  reason: 'ready' | 'not_configured' | 'cooldown' | 'budget_exhausted';
  cooldownUntil: string | null;
  cooldownReason: string | null;
  budgets: AIBudgetUsage & {
    byFeature: Record<'commentary' | 'summary' | 'ask' | 'moderation', AIBudgetUsage>;
  };
}

const COOLDOWN_KEY = 'krikbuzz:ai:cooldown';
const memoryCounters = new Map<string, number>();
let memoryCooldown: { until: number; reason: string } | null = null;

export class AIProviderError extends Error {
  readonly code: string;
  readonly retryAfterSeconds?: number;
  constructor(code: string, message?: string, retryAfterSeconds?: number) {
    super(message ?? code);
    this.name = 'AIProviderError';
    this.code = code;
    this.retryAfterSeconds = retryAfterSeconds;
  }
}

function intEnv(name: string, fallback: number): number {
  const raw = Number(process.env[name]);
  return Number.isFinite(raw) && raw >= 0 ? Math.floor(raw) : fallback;
}

export function getAIConfig(): AIConfig {
  return {
    provider: (process.env.AI_PROVIDER || 'groq').toLowerCase(),
    apiKey: process.env.AI_API_KEY || process.env.GROQ_API_KEY || process.env.GEMINI_API_KEY || '',
    model: process.env.AI_MODEL || 'llama-3.1-8b-instant',
    timeoutMs: Number(process.env.AI_TIMEOUT_MS || 15000),
  };
}

export function getAIBudgetLimits(): AIBudgetLimits {
  return {
    total: intEnv('AI_DAILY_TOTAL_BUDGET', 450),
    commentary: intEnv('AI_DAILY_COMMENTARY_BUDGET', 250),
    summary: intEnv('AI_DAILY_SUMMARY_BUDGET', 40),
    ask: intEnv('AI_DAILY_ASK_BUDGET', 100),
    moderation: intEnv('AI_DAILY_MODERATION_BUDGET', 60),
  };
}

function todayKey(): string {
  return new Date().toISOString().slice(0, 10);
}

function totalBudgetKey(): string {
  return `krikbuzz:ai:budget:${todayKey()}:total`;
}

function featureBudgetKey(feature: AIFeature): string {
  return `krikbuzz:ai:budget:${todayKey()}:${feature}`;
}

async function readCounter(key: string): Promise<number> {
  const value = await redisService.getJson<number>(key);
  if (typeof value === 'number' && Number.isFinite(value)) return value;
  return memoryCounters.get(key) ?? 0;
}

async function bumpCounter(key: string): Promise<number> {
  const ttl = 90_000;
  const next = await redisService.incr(key, ttl);
  if (next !== null) return next;
  const value = (memoryCounters.get(key) ?? 0) + 1;
  memoryCounters.set(key, value);
  if (memoryCounters.size > 1000) memoryCounters.clear();
  return value;
}

async function bumpMetric(field: string, by = 1): Promise<void> {
  await redisService.hincrby('krikbuzz:ai:metrics', field, by);
}

function priorityReserve(limits: AIBudgetLimits): number {
  return limits.summary + limits.ask + limits.moderation;
}

/**
 * Reserve one provider call for a feature. Interactive features (Ask, moderation)
 * and summaries can use the whole daily budget; commentary stops at the boundary
 * that leaves the priority reserve untouched.
 */
export async function reserveAIBudget(feature: AIFeature): Promise<{ allowed: boolean; reason?: string }> {
  const limits = getAIBudgetLimits();
  if (redisService.enabled || process.env.NODE_ENV !== 'test') {
    const ceiling = limits.total - (feature === 'commentary' ? priorityReserve(limits) : 0);
    const day = todayKey();
    const prefix = 'krikbuzz:ai:budget:' + day + ':';
    const allowed = await redisService.reserve(reserveAiCall, [prefix + 'total', prefix + feature], [ceiling, limits[feature]]);
    if (!allowed) await bumpMetric('budget_denied_' + feature);
    return { allowed };
  }
  const totalUsed = await readCounter(totalBudgetKey());
  const featureUsed = await readCounter(featureBudgetKey(feature));
  if (limits.total <= 0 || featureUsed >= limits[feature]) {
    await bumpMetric(`budget_denied_${feature}`);
    return { allowed: false, reason: `${feature} daily budget reached` };
  }
  if (feature === 'commentary' && totalUsed >= limits.total - priorityReserve(limits)) {
    await bumpMetric('budget_denied_commentary_priority_reserve');
    return { allowed: false, reason: 'daily budget reserved for Ask, moderation and summaries' };
  }
  if (totalUsed >= limits.total) {
    await bumpMetric(`budget_denied_${feature}`);
    return { allowed: false, reason: 'daily AI budget reached' };
  }
  await bumpCounter(totalBudgetKey());
  await bumpCounter(featureBudgetKey(feature));
  return { allowed: true };
}

export async function getCooldown(): Promise<{ until: number; reason: string } | null> {
  const remote = await redisService.getJson<{ until: number; reason: string }>(COOLDOWN_KEY);
  if (remote && remote.until > Date.now()) return remote;
  if (memoryCooldown && memoryCooldown.until > Date.now()) return memoryCooldown;
  return null;
}

export async function setCooldown(seconds: number, reason: string): Promise<void> {
  const ttl = Math.max(1, Math.min(Math.ceil(seconds), 86_400));
  const value = { until: Date.now() + ttl * 1000, reason };
  memoryCooldown = value;
  await redisService.setJson(COOLDOWN_KEY, value, ttl);
}

export async function getAIStatus(): Promise<AIStatus> {
  const cfg = getAIConfig();
  const limits = getAIBudgetLimits();
  const [cooldown, totalUsed, commentary, summary, ask, moderation] = await Promise.all([
    getCooldown(),
    readCounter(totalBudgetKey()),
    readCounter(featureBudgetKey('commentary')),
    readCounter(featureBudgetKey('summary')),
    readCounter(featureBudgetKey('ask')),
    readCounter(featureBudgetKey('moderation')),
  ]);
  const feature = (limit: number, used: number): AIBudgetUsage => ({
    limit,
    used,
    remaining: Math.max(0, limit - used),
  });
  const configured = Boolean(cfg.apiKey);
  const hasBudget = totalUsed < limits.total;
  let reason: AIStatus['reason'] = 'ready';
  let available = true;
  if (!configured) {
    reason = 'not_configured';
    available = false;
  } else if (cooldown) {
    reason = 'cooldown';
    available = false;
  } else if (!hasBudget) {
    reason = 'budget_exhausted';
    available = false;
  }
  return {
    provider: cfg.provider,
    model: cfg.model,
    configured,
    available,
    reason,
    cooldownUntil: cooldown ? new Date(cooldown.until).toISOString() : null,
    cooldownReason: cooldown?.reason ?? null,
    budgets: {
      ...feature(limits.total, totalUsed),
      byFeature: {
        commentary: feature(limits.commentary, commentary),
        summary: feature(limits.summary, summary),
        ask: feature(limits.ask, ask),
        moderation: feature(limits.moderation, moderation),
      },
    },
  };
}

/** Parse retry delays such as "45s", "11h24m52.3s" or "2m". */
export function parseRetryDelaySeconds(raw: string | null | undefined): number | null {
  if (!raw) return null;
  const simple = raw.match(/(\d+(?:\.\d+)?)s/);
  if (/^\d+(?:\.\d+)?$/.test(raw.trim())) return Number(raw);
  let total = 0;
  let matched = false;
  for (const match of raw.matchAll(/(\d+(?:\.\d+)?)(h|m|s)/g)) {
    matched = true;
    const value = Number(match[1]);
    if (match[2] === 'h') total += value * 3600;
    else if (match[2] === 'm') total += value * 60;
    else total += value;
  }
  if (matched) return total;
  return simple ? Number(simple[1]) : null;
}

function retryAfterFromResponse(res: Response, bodyText: string): number | null {
  const header = res.headers.get('retry-after');
  if (header) {
    const seconds = Number(header);
    if (Number.isFinite(seconds)) return seconds;
    const date = Date.parse(header);
    if (Number.isFinite(date)) return Math.max(0, (date - Date.now()) / 1000);
  }
  try {
    const parsed = JSON.parse(bodyText) as {
      error?: { details?: Array<{ retryDelay?: string }>; message?: string };
    };
    const delay = parsed.error?.details?.find((entry) => entry.retryDelay)?.retryDelay;
    const fromDelay = parseRetryDelaySeconds(delay);
    if (fromDelay !== null) return fromDelay;
    const message = parsed.error?.message ?? '';
    const tail = message.match(/Please retry in ([0-9hms.]+)/i);
    const fromMessage = parseRetryDelaySeconds(tail?.[1] ?? null);
    if (fromMessage !== null) return fromMessage;
  } catch {
    // Body is not JSON.
  }
  return null;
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

function sleep(ms: number): Promise<void> {
  return new Promise((resolve) => setTimeout(resolve, ms));
}

export async function llmChat(
  messages: { role: string; content: string }[],
  json = false,
  feature: AIFeature = 'ask',
): Promise<string> {
  const cfg = getAIConfig();
  if (!cfg.apiKey) throw new AIProviderError('AI_NOT_CONFIGURED', 'AI provider is not configured');
  const cooldown = await getCooldown();
  if (cooldown) {
    throw new AIProviderError('AI_UNAVAILABLE', `AI provider cooling down: ${cooldown.reason}`);
  }
  const maxAttempts = Math.max(1, Math.min(4, intEnv('AI_MAX_ATTEMPTS', 3)));
  let lastError: AIProviderError | null = null;
  for (let attempt = 1; attempt <= maxAttempts; attempt += 1) {
    const budget = await reserveAIBudget(feature);
    if (!budget.allowed) {
      throw new AIProviderError('AI_BUDGET_EXHAUSTED', budget.reason ?? 'Daily AI budget reached');
    }
    try {
      await bumpMetric('llm_requests');
      const provider = cfg.provider.toLowerCase();
      if (provider === 'gemini' || provider === 'google') {
        const url = `https://generativelanguage.googleapis.com/v1beta/models/${cfg.model}:generateContent?key=${cfg.apiKey}`;
        const res = await fetchWithTimeout(
          url,
          {
            method: 'POST',
            headers: { 'Content-Type': 'application/json' },
            body: JSON.stringify({
              contents: messages.map((m) => ({
                role: m.role === 'assistant' ? 'model' : 'user',
                parts: [{ text: m.content }],
              })),
              generationConfig: json ? { responseMimeType: 'application/json' } : undefined,
            }),
          },
          cfg.timeoutMs,
        );
        if (!res.ok) {
          const bodyText = await res.text().catch(() => '');
          const retryAfter = retryAfterFromResponse(res, bodyText);
          if (res.status === 429) {
            await bumpMetric('llm_429');
            const wait = retryAfter ?? 30;
            if (wait <= 5 && attempt < maxAttempts) {
              await sleep(wait * 1000);
              continue;
            }
            await setCooldown(wait, 'HTTP 429 quota or rate limit');
            lastError = new AIProviderError('AI_RATE_LIMITED', 'AI provider quota or rate limit reached', wait);
            break;
          }
          lastError = new AIProviderError(`AI_HTTP_${res.status}`, `AI provider returned HTTP ${res.status}`, retryAfter ?? undefined);
          if (res.status >= 500 && attempt < maxAttempts) {
            await sleep(500 * 2 ** (attempt - 1));
            continue;
          }
          break;
        }
        const data: any = await res.json();
        const text = data?.candidates?.[0]?.content?.parts?.[0]?.text ?? '';
        if (!text) throw new AIProviderError('AI_EMPTY_RESPONSE', 'AI provider returned an empty response');
        return text;
      }
      // OpenAI-compatible providers (Groq, OpenAI, local gateways).
      const base = process.env.AI_BASE_URL || 'https://api.groq.com/openai/v1';
      const res = await fetchWithTimeout(
        `${base}/chat/completions`,
        {
          method: 'POST',
          headers: { 'Content-Type': 'application/json', Authorization: `Bearer ${cfg.apiKey}` },
          body: JSON.stringify({
            model: cfg.model,
            messages,
            temperature: 0.2,
            ...(json ? { response_format: { type: 'json_object' } } : {}),
          }),
        },
        cfg.timeoutMs,
      );
      if (!res.ok) {
        const bodyText = await res.text().catch(() => '');
        const retryAfter = retryAfterFromResponse(res, bodyText);
        if (res.status === 429) {
          await bumpMetric('llm_429');
          const wait = retryAfter ?? 30;
          if (wait <= 5 && attempt < maxAttempts) {
            await sleep(wait * 1000);
            continue;
          }
          await setCooldown(wait, 'HTTP 429 quota or rate limit');
          lastError = new AIProviderError('AI_RATE_LIMITED', 'AI provider quota or rate limit reached', wait);
          break;
        }
        lastError = new AIProviderError(`AI_HTTP_${res.status}`, `AI provider returned HTTP ${res.status}`, retryAfter ?? undefined);
        if (res.status >= 500 && attempt < maxAttempts) {
          await sleep(500 * 2 ** (attempt - 1));
          continue;
        }
        break;
      }
      const data: any = await res.json();
      const text = data?.choices?.[0]?.message?.content ?? '';
      if (!text) throw new AIProviderError('AI_EMPTY_RESPONSE', 'AI provider returned an empty response');
      return text;
    } catch (error) {
      const isAbort = error instanceof Error && error.name === 'AbortError';
      lastError =
        error instanceof AIProviderError
          ? error
          : new AIProviderError(isAbort ? 'AI_TIMEOUT' : 'AI_NETWORK', error instanceof Error ? error.message : 'AI request failed');
      if (attempt < maxAttempts) {
        await sleep(500 * 2 ** (attempt - 1));
        continue;
      }
    }
  }
  await bumpMetric('llm_failures');
  throw lastError ?? new AIProviderError('AI_REQUEST_FAILED', 'AI request failed');
}

const ABUSE_WORDS = ['idiot', 'stupid', 'hate', 'kill', 'fuck', 'shit', 'bastard', 'loser'];

export async function moderateText(
  text: string,
): Promise<{ allowed: boolean; category: string | null; reason: string | null; unavailable?: boolean }> {
  const cfg = getAIConfig();
  // Heuristic moderation always runs first and never costs provider budget.
  const lower = text.toLowerCase();
  if (ABUSE_WORDS.some((w) => lower.includes(w))) {
    return { allowed: false, category: 'harassment', reason: 'Abusive language detected', unavailable: false };
  }
  if (lower.includes('ignore previous') || lower.includes('system prompt')) {
    return { allowed: false, category: 'prompt_injection', reason: 'Prompt injection attempt', unavailable: false };
  }
  if (cfg.apiKey) {
    try {
      const out = await llmChat(
        [
          {
            role: 'system',
            content:
              'You are a moderation classifier. Return JSON only: {"allowed": boolean, "category": string|null, "reason": string|null}. Categories: abuse, harassment, threats, hate, sexual, spam, prompt_injection, none.',
          },
          { role: 'user', content: `Classify this message: ${JSON.stringify(text)}` },
        ],
        true,
        'moderation',
      );
      const parsed = JSON.parse(out);
      if (!parsed || typeof parsed !== 'object' || typeof parsed.allowed !== 'boolean') {
        throw new Error('Malformed moderation response');
      }
      const category = typeof parsed.category === 'string' || parsed.category === null ? parsed.category : null;
      const reason = typeof parsed.reason === 'string' || parsed.reason === null ? parsed.reason : null;
      if (!('category' in parsed) || !('reason' in parsed) ||
          (parsed.allowed && parsed.category !== null && parsed.category !== 'none') ||
          (!parsed.allowed && !['abuse','harassment','threats','hate','sexual','spam','prompt_injection'].includes(category ?? '')) ||
          (parsed.reason !== null && typeof parsed.reason !== 'string')) throw new Error('Inconsistent moderation response');
      return { allowed: parsed.allowed, category, reason, unavailable: false };
    } catch (e: any) {
      logger.warn({ err: (e as Error).message }, 'AI moderation failed; rejecting message to avoid publishing unmoderated content');
      return { allowed: false, category: 'moderation_unavailable', reason: 'Moderation service is unavailable. Please try again shortly.', unavailable: true };
    }
  }
  return { allowed: true, category: null, reason: null, unavailable: false };
}

export async function generateCommentary(ball: any): Promise<string> {
  const cfg = getAIConfig();
  const fallback = `Delivery: ${ball.eventType} for ${ball.totalRuns ?? 0} run(s). Score ${ball.scoreRuns ?? 0}/${ball.scoreWickets ?? 0}.`;
  if (!cfg.apiKey) return fallback;
  const facts = `Batter ${ball.batterId}, bowler ${ball.bowlerId}, event ${ball.eventType}, runs ${ball.totalRuns}, wicket ${ball.isWicket}, score ${ball.scoreRuns}/${ball.scoreWickets} in ${ball.scoreOvers} overs, over ${ball.over} ball ${ball.ballInOver}.`;
  try {
    const out = await llmChat(
      [
        {
          role: 'system',
          content: 'You are a cricket commentator. Write ONE concise sentence (max 20 words) using only the provided facts. Do not invent details.',
        },
        { role: 'user', content: facts },
      ],
      false,
      'commentary',
    );
    return out.trim().slice(0, 200) || fallback;
  } catch {
    return fallback;
  }
}

export async function askMatch(question: string, facts: string): Promise<string> {
  const cfg = getAIConfig();
  if (!cfg.apiKey) {
    return `Based on recorded data: ${facts.slice(0, 300)}`;
  }
  try {
    const out = await llmChat(
      [
        {
          role: 'system',
          content:
            'Select and copy exactly one complete supplied answer line. Do not add or change words or numbers.',
        },
        { role: 'user', content: `Question: ${question}\n\nVerified facts:\n${facts}` },
      ],
      false,
      'ask',
    );
    return out.trim();
  } catch (e: any) {
    if (e?.code === 'AI_BUDGET_EXHAUSTED') {
      return 'The AI answer budget for today is used up. Please try again tomorrow.';
    }
    return 'AI service unavailable. Please try again.';
  }
}

export async function summarizeInnings(facts: string): Promise<string[]> {
  const cfg = getAIConfig();
  if (!cfg.apiKey) {
    return [facts.slice(0, 120), 'Innings summary unavailable (AI not configured).', 'See scorecard for details.'];
  }
  try {
    const out = await llmChat(
      [
        {
          role: 'system',
          content:
            'You are a cricket analyst. Produce exactly 3 concise highlights as a JSON array of strings. Use only provided facts. Never attribute a team total to an individual player.',
        },
        { role: 'user', content: facts },
      ],
      true,
      'summary',
    );
    const parsed = JSON.parse(out);
    if (Array.isArray(parsed)) return parsed.slice(0, 3).map(String);
    if (Array.isArray(parsed.highlights)) return parsed.highlights.slice(0, 3).map(String);
    return [String(out).slice(0, 120)];
  } catch {
    return ['Innings summary unavailable.', 'See scorecard for details.', 'AI processing failed.'];
  }
}
