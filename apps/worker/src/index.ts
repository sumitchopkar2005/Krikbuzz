import 'dotenv/config';
import { Worker, type Job } from 'bullmq';
import IORedis from 'ioredis';
import { prisma } from '@krikbuzz/database';
import pino from 'pino';
import { validateSummaryHighlights, type SummaryFacts } from './summary-validation';

const logger = pino({ level: process.env.LOG_LEVEL || 'info' });

function redisConnection() {
  const url = process.env.REDIS_URL || 'redis://127.0.0.1:6379';
  const parsed = new URL(url);
  return {
    host: parsed.hostname,
    port: Number(parsed.port || 6379),
    ...(parsed.password ? { password: parsed.password } : {}),
    maxRetriesPerRequest: null as null,
  };
}

const publisher = new IORedis(process.env.REDIS_URL || 'redis://127.0.0.1:6379', { maxRetriesPerRequest: null });
publisher.on('error', (err) => logger.warn({ err: err.message }, 'worker redis error'));

const metricsRedis = new IORedis(process.env.REDIS_URL || 'redis://127.0.0.1:6379', { maxRetriesPerRequest: null });
metricsRedis.on('error', () => undefined);

async function bumpMetric(field: string, by = 1): Promise<void> {
  try {
    await metricsRedis.hincrby('krikbuzz:ai:metrics', field, by);
  } catch {
    // Metrics are best-effort.
  }
}

export function getAIConfig() {
  return {
    provider: (process.env.AI_PROVIDER || 'groq').toLowerCase(),
    apiKey: process.env.AI_API_KEY || process.env.GROQ_API_KEY || process.env.GEMINI_API_KEY || '',
    model: process.env.AI_MODEL || 'llama-3.1-8b-instant',
    timeoutMs: Number(process.env.AI_TIMEOUT_MS || 12000),
  };
}

// ---------------------------------------------------------------------------
// Sustainable AI governance: daily feature budgets, shared cooldown and
// rate-limit-aware retries. All workers and API instances share Redis keys.
// ---------------------------------------------------------------------------

type AIFeature = 'summary' | 'commentary';

function intEnv(name: string, fallback: number): number {
  const value = Number(process.env[name]);
  return Number.isFinite(value) && value >= 0 ? Math.floor(value) : fallback;
}

function budgetLimits() {
  return {
    total: intEnv('AI_DAILY_TOTAL_BUDGET', 450),
    commentary: intEnv('AI_DAILY_COMMENTARY_BUDGET', 250),
    summary: intEnv('AI_DAILY_SUMMARY_BUDGET', 40),
    ask: intEnv('AI_DAILY_ASK_BUDGET', 100),
    moderation: intEnv('AI_DAILY_MODERATION_BUDGET', 60),
  };
}

function dayKey(): string {
  return new Date().toISOString().slice(0, 10);
}

function totalBudgetKey(): string {
  return `krikbuzz:ai:budget:${dayKey()}:total`;
}

function featureBudgetKey(feature: AIFeature): string {
  return `krikbuzz:ai:budget:${dayKey()}:${feature}`;
}

async function readCounter(key: string): Promise<number> {
  const raw = await metricsRedis.get(key).catch(() => null);
  const value = raw ? Number(raw) : 0;
  return Number.isFinite(value) ? value : 0;
}

async function incrementCounter(key: string): Promise<void> {
  try {
    await metricsRedis.incr(key);
    await metricsRedis.expire(key, 90_000);
  } catch {
    // If Redis is down, budgets fail open; provider cooldown still protects calls.
  }
}

async function reserveBudget(feature: AIFeature): Promise<boolean> {
  const limits = budgetLimits();
  const [totalUsed, featureUsed] = await Promise.all([readCounter(totalBudgetKey()), readCounter(featureBudgetKey(feature))]);
  const priorityReserve = limits.summary + limits.ask + limits.moderation;
  if (totalUsed >= limits.total || featureUsed >= limits[feature]) {
    await bumpMetric(`budget_denied_${feature}`);
    return false;
  }
  if (feature === 'commentary' && totalUsed >= limits.total - priorityReserve) {
    await bumpMetric('budget_denied_commentary_priority_reserve');
    return false;
  }
  await incrementCounter(totalBudgetKey());
  await incrementCounter(featureBudgetKey(feature));
  return true;
}

const COOLDOWN_KEY = 'krikbuzz:ai:cooldown';

async function getCooldown(): Promise<{ until: number; reason: string } | null> {
  try {
    const raw = await metricsRedis.get(COOLDOWN_KEY);
    if (!raw) return null;
    const parsed = JSON.parse(raw) as { until: number; reason: string };
    if (parsed.until > Date.now()) return parsed;
    return null;
  } catch {
    return null;
  }
}

async function setCooldown(seconds: number, reason: string): Promise<void> {
  const ttl = Math.max(1, Math.min(Math.ceil(seconds), 86_400));
  const value = JSON.stringify({ until: Date.now() + ttl * 1000, reason });
  try {
    await metricsRedis.set(COOLDOWN_KEY, value, 'EX', ttl);
  } catch {
    // Best effort.
  }
}

function parseRetryDelaySeconds(raw: string | null | undefined): number | null {
  if (!raw) return null;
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
  return matched ? total : null;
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
    const tail = (parsed.error?.message ?? '').match(/Please retry in ([0-9hms.]+)/i);
    const fromMessage = parseRetryDelaySeconds(tail?.[1] ?? null);
    if (fromMessage !== null) return fromMessage;
  } catch {
    // Non-JSON body.
  }
  return null;
}

async function fetchWithTimeout(url: string, init: RequestInit, ms: number): Promise<Response> {
  const controller = new AbortController();
  const timer = setTimeout(() => controller.abort(), ms);
  try {
    return await fetch(url, { ...init, signal: controller.signal });
  } finally {
    clearTimeout(timer);
  }
}

function sleep(ms: number): Promise<void> {
  return new Promise((resolve) => setTimeout(resolve, ms));
}

async function llmChat(messages: { role: string; content: string }[], json = false, feature: AIFeature = 'commentary'): Promise<string> {
  const cfg = getAIConfig();
  if (!cfg.apiKey) throw new Error('AI_NOT_CONFIGURED');
  const cooldown = await getCooldown();
  if (cooldown) throw new Error('AI_COOLDOWN');
  const allowed = await reserveBudget(feature);
  if (!allowed) throw new Error('AI_BUDGET_EXHAUSTED');

  const maxAttempts = Math.max(1, Math.min(4, intEnv('AI_MAX_ATTEMPTS', 3)));
  let lastError: Error = new Error('AI_REQUEST_FAILED');
  for (let attempt = 1; attempt <= maxAttempts; attempt += 1) {
    try {
      await bumpMetric('llm_requests');
      if (cfg.provider === 'gemini' || cfg.provider === 'google') {
        const url = `https://generativelanguage.googleapis.com/v1beta/models/${cfg.model}:generateContent?key=${cfg.apiKey}`;
        const res = await fetchWithTimeout(
          url,
          {
            method: 'POST',
            headers: { 'Content-Type': 'application/json' },
            body: JSON.stringify({
              contents: messages.map((m) => ({ role: m.role === 'assistant' ? 'model' : 'user', parts: [{ text: m.content }] })),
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
            throw new Error('AI_RATE_LIMITED');
          }
          if (res.status >= 500 && attempt < maxAttempts) {
            await sleep(500 * 2 ** (attempt - 1));
            continue;
          }
          throw new Error(`AI_HTTP_${res.status}`);
        }
        const data: any = await res.json();
        const text = data?.candidates?.[0]?.content?.parts?.[0]?.text ?? '';
        if (!text) throw new Error('AI_EMPTY_RESPONSE');
        return text;
      }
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
          throw new Error('AI_RATE_LIMITED');
        }
        if (res.status >= 500 && attempt < maxAttempts) {
          await sleep(500 * 2 ** (attempt - 1));
          continue;
        }
        throw new Error(`AI_HTTP_${res.status}`);
      }
      const data: any = await res.json();
      const text = data?.choices?.[0]?.message?.content ?? '';
      if (!text) throw new Error('AI_EMPTY_RESPONSE');
      return text;
    } catch (error: any) {
      lastError = error instanceof Error ? error : new Error(String(error));
      if (lastError.message === 'AI_RATE_LIMITED') break;
      if (attempt < maxAttempts) {
        await sleep(500 * 2 ** (attempt - 1));
        continue;
      }
    }
  }
  await bumpMetric('llm_failures');
  throw lastError;
}

function fallbackCommentary(ball: any): string {
  const batter = ball.batter?.fullName || 'Batter';
  const bowler = ball.bowler?.fullName || 'Bowler';
  return `${bowler} to ${batter}: ${ball.eventType} for ${ball.totalRuns} run(s). Score ${ball.scoreRuns}/${ball.scoreWickets} after ${ball.scoreOvers} overs.`;
}

function commentaryFacts(ball: any): string {
  return `Batter ${ball.batter?.fullName || ball.batterId}, bowler ${ball.bowler?.fullName || ball.bowlerId}, event ${ball.eventType}, runs ${ball.totalRuns}, wicket ${ball.isWicket}, score ${ball.scoreRuns}/${ball.scoreWickets} in ${ball.scoreOvers} overs, over ${ball.over} ball ${ball.ballInOver}.`;
}

// ---------------------------------------------------------------------------
// Commentary batching: selected balls that arrive close together share one
// provider request. Single items still use one request.
// ---------------------------------------------------------------------------

interface CommentaryBatchItem {
  ball: any;
  resolve: (text: string | null) => void;
}

const BATCH_SIZE = Math.max(1, intEnv('AI_COMMENTARY_BATCH_SIZE', 4));
const BATCH_WINDOW_MS = intEnv('AI_COMMENTARY_BATCH_MS', 400);
let batch: CommentaryBatchItem[] = [];
let batchTimer: NodeJS.Timeout | null = null;

function flushCommentaryBatch(): void {
  if (batchTimer) {
    clearTimeout(batchTimer);
    batchTimer = null;
  }
  const items = batch;
  batch = [];
  if (items.length === 0) return;
  void (async () => {
    try {
      if (items.length === 1) {
        const out = await llmChat(
          [
            {
              role: 'system',
              content: 'You are a cricket commentator. Write ONE concise sentence (max 20 words) using only the provided committed ball facts. Do not invent details.',
            },
            { role: 'user', content: commentaryFacts(items[0].ball) },
          ],
          false,
          'commentary',
        );
        const text = out.trim().slice(0, 200);
        items[0].resolve(text || null);
        if (text) await bumpMetric('llm_commentary_balls');
        return;
      }
      const numbered = items.map((item, index) => `${index + 1}. ${commentaryFacts(item.ball)}`).join('\n');
      const out = await llmChat(
        [
          {
            role: 'system',
            content:
              'You are a cricket commentator. For each numbered ball return ONE concise sentence (max 20 words) using only that ball facts. Return JSON only: {"lines": ["...", "..."]} with one line per ball in the same order. Do not invent details.',
          },
          { role: 'user', content: numbered },
        ],
        true,
        'commentary',
      );
      const parsed = JSON.parse(out);
      const lines = parsed?.lines;
      if (!Array.isArray(lines) || lines.length !== items.length) throw new Error('Batch response shape mismatch');
      let delivered = 0;
      items.forEach((item, index) => {
        const text = String(lines[index] ?? '').trim().slice(0, 200);
        if (text) delivered += 1;
        item.resolve(text || null);
      });
      await bumpMetric('llm_commentary_batches');
      if (delivered > 0) await bumpMetric('llm_commentary_balls', delivered);
    } catch (e: any) {
      logger.warn({ err: e?.message, count: items.length }, 'LLM commentary failed; using fallback');
      for (const item of items) item.resolve(null);
    }
  })();
}

function queueCommentaryLlm(ball: any): Promise<string | null> {
  return new Promise((resolve) => {
    batch.push({ ball, resolve });
    if (batch.length >= BATCH_SIZE) {
      flushCommentaryBatch();
      return;
    }
    if (!batchTimer) batchTimer = setTimeout(flushCommentaryBatch, BATCH_WINDOW_MS);
  });
}

let lastCommentaryLlmAt = 0;

async function generateCommentary(ball: any): Promise<{ text: string; source: string }> {
  const cfg = getAIConfig();
  if (!cfg.apiKey) return { text: fallbackCommentary(ball), source: 'fallback' };
  // Sampling keeps continuous ball generation inside provider budgets:
  // key moments plus every Nth ball, and at most one selection per interval.
  const isKeyMoment = Boolean(ball.isWicket) || ball.eventType === 'FOUR' || ball.eventType === 'SIX';
  const everyN = Math.max(1, intEnv('AI_COMMENTARY_EVERY_N', 20));
  if (!isKeyMoment && Number(ball.seq) % everyN !== 0) {
    await bumpMetric('commentary_sampled_out');
    return { text: fallbackCommentary(ball), source: 'fallback' };
  }
  const minIntervalMs = intEnv('AI_MIN_INTERVAL_MS', 30000);
  const now = Date.now();
  if (lastCommentaryLlmAt > 0 && now - lastCommentaryLlmAt < minIntervalMs) {
    await bumpMetric('commentary_throttled');
    return { text: fallbackCommentary(ball), source: 'fallback' };
  }
  lastCommentaryLlmAt = now;
  const text = await queueCommentaryLlm(ball);
  if (!text) return { text: fallbackCommentary(ball), source: 'fallback' };
  return { text, source: 'ai' };
}

async function processCommentary(job: Job): Promise<void> {
  const { matchPublicId, internalMatchId, cycleId, seq } = job.data as {
    matchPublicId: string; internalMatchId: string; cycleId: string; seq: number;
  };
  const existing = await prisma.aICommentary.findUnique({ where: { matchId_seq: { matchId: internalMatchId, seq } } });
  if (existing) return;
  const ball = await prisma.ball.findFirst({
    where: { matchId: internalMatchId, seq },
    include: { batter: true, bowler: true },
  });
  if (!ball) throw new Error(`Ball not found for match ${internalMatchId} seq ${seq}`);
  const result = await generateCommentary(ball);
  try {
    await prisma.aICommentary.create({
      data: { matchId: internalMatchId, cycleId, seq, text: result.text, source: result.source },
    });
  } catch {
    // Unique constraint: another worker already stored it.
    return;
  }
  await publisher.publish(`krikbuzz:events:match:${matchPublicId}`, JSON.stringify({
    type: 'commentary.created', matchId: matchPublicId, seq, text: result.text, source: result.source,
  }));
  await bumpMetric(result.source === 'ai' ? 'commentary_ai' : 'commentary_fallback');
}

function fallbackSummary(facts: { team: string; totalRuns: number; wickets: number; overs: string; topBatter?: string; topBowler?: string }): string[] {
  return [
    `${facts.team} finished on ${facts.totalRuns}/${facts.wickets} in ${facts.overs} overs.`,
    facts.topBatter ? `Top scorer: ${facts.topBatter}.` : 'No individual batting highlight was recorded.',
    facts.topBowler ? `Leading bowler: ${facts.topBowler}.` : 'No individual bowling highlight was recorded.',
  ];
}

async function generateSummary(facts: SummaryFacts): Promise<{ highlights: string[]; source: string }> {
  const cfg = getAIConfig();
  if (!cfg.apiKey) return { highlights: fallbackSummary(facts), source: 'fallback' };
  // Facts deliberately exclude team boundary totals and extras: models repeatedly
  // attributed them to the top scorer.
  const text = `Team ${facts.team}. Score ${facts.totalRuns}/${facts.wickets} in ${facts.overs} overs. Run rate ${facts.runRate}. Top scorer ${facts.topBatter || 'none'}. Best bowler ${facts.topBowler || 'none'}.`;
  try {
    const out = await llmChat(
      [
        {
          role: 'system',
          content:
            'You are a cricket analyst. Return JSON only with key "highlights": an array of exactly 3 concise sentences. Use only the provided verified facts. Only state the top scorer runs for the top scorer, the best bowler figures for that bowler, and the team score and run rate with the team. Never mention fours, sixes, boundaries or extras. Never attribute a figure to a different person than the facts state.',
        },
        { role: 'user', content: text },
      ],
      true,
      'summary',
    );
    const parsed = JSON.parse(out);
    const arr = Array.isArray(parsed) ? parsed : parsed.highlights;
    if (!Array.isArray(arr) || arr.length < 3) throw new Error('Invalid summary shape');
    const highlights = arr.slice(0, 3).map((item: unknown) => String(item).trim());
    const invalid = validateSummaryHighlights(highlights, facts);
    if (invalid) {
      await bumpMetric('summary_validation_failed');
      throw new Error(`Summary grounding check failed: ${invalid}`);
    }
    return { highlights, source: 'ai' };
  } catch (e: any) {
    await bumpMetric('llm_failures');
    logger.warn({ err: e?.message }, 'LLM summary failed; using fallback');
    return { highlights: fallbackSummary(facts), source: 'fallback' };
  }
}

async function processSummary(job: Job): Promise<void> {
  const { matchPublicId, cycleId, innings: inningsNumber } = job.data as {
    matchPublicId: string; internalMatchId: string; cycleId: string; innings: number;
  };
  const existing = await prisma.aIInningsSummary.findUnique({
    where: { cycleId_innings: { cycleId, innings: inningsNumber } },
  });
  if (existing) return;
  const innings = await prisma.innings.findUnique({
    where: { cycleId_inningsNumber: { cycleId, inningsNumber } },
    include: { battingTeam: true },
  });
  if (!innings) throw new Error(`Innings not found for cycle ${cycleId} innings ${inningsNumber}`);
  const [batters, bowlers] = await Promise.all([
    prisma.battingStatistics.findMany({ where: { inningsId: innings.id }, orderBy: { runs: 'desc' }, take: 1 }),
    prisma.bowlingStatistics.findMany({ where: { inningsId: innings.id }, orderBy: [{ wickets: 'desc' }, { runsConceded: 'asc' }], take: 1 }),
  ]);
  const topBatterEntry = batters[0];
  const topBowlerEntry = bowlers[0];
  const [topBatterName, topBowlerName] = await Promise.all([
    topBatterEntry ? prisma.player.findUnique({ where: { id: topBatterEntry.playerId }, select: { fullName: true } }) : null,
    topBowlerEntry ? prisma.player.findUnique({ where: { id: topBowlerEntry.playerId }, select: { fullName: true } }) : null,
  ]);
  const facts: SummaryFacts = {
    team: innings.battingTeam.name,
    totalRuns: innings.totalRuns,
    wickets: innings.wickets,
    overs: `${Math.floor(innings.legalBalls / 6)}.${innings.legalBalls % 6}`,
    runRate: innings.legalBalls > 0 ? ((innings.totalRuns * 6) / innings.legalBalls).toFixed(2) : '0.00',
    topBatter: topBatterEntry ? `${topBatterName?.fullName || 'Batter'} ${topBatterEntry.runs} runs` : undefined,
    topBatterName: topBatterEntry ? topBatterName?.fullName : undefined,
    topBatterRuns: topBatterEntry?.runs,
    topBowler: topBowlerEntry ? `${topBowlerName?.fullName || 'Bowler'} ${topBowlerEntry.wickets}/${topBowlerEntry.runsConceded}` : undefined,
    topBowlerName: topBowlerEntry ? topBowlerName?.fullName : undefined,
    topBowlerWickets: topBowlerEntry?.wickets,
    topBowlerConceded: topBowlerEntry?.runsConceded,
  };
  const { highlights, source } = await generateSummary(facts);
  const stored = { highlights, source };
  try {
    await prisma.aIInningsSummary.create({
      data: {
        matchId: (await prisma.match.findUnique({ where: { publicId: matchPublicId }, select: { id: true } }))?.id || job.data.internalMatchId,
        cycleId,
        innings: inningsNumber,
        highlights: stored as any,
      },
    });
  } catch {
    return;
  }
  await publisher.publish(`krikbuzz:events:match:${matchPublicId}`, JSON.stringify({
    type: 'innings.summary', matchId: matchPublicId, innings: inningsNumber, highlights, source,
  }));
  await bumpMetric(source === 'ai' ? 'summary_ai' : 'summary_fallback');
}

async function main() {
  const connection = redisConnection();
  const commentaryWorker = new Worker('ai-commentary', processCommentary, { connection, concurrency: 2 });
  const summaryWorker = new Worker('ai-summary', processSummary, { connection, concurrency: 1 });
  for (const worker of [commentaryWorker, summaryWorker]) {
    worker.on('failed', (job, err) => {
      logger.warn({ jobId: job?.id, err: err.message }, 'AI job failed');
      void bumpMetric('jobs_failed');
    });
    worker.on('completed', (job) => {
      void bumpMetric('jobs_completed');
      logger.debug({ jobId: job.id }, 'AI job completed');
    });
  }
  await metricsRedis.hset('krikbuzz:ai:worker', 'startedAt', JSON.stringify(new Date().toISOString())).catch(() => undefined);
  const heartbeat = setInterval(() => {
    void metricsRedis.set('krikbuzz:ai:worker:heartbeat', JSON.stringify(new Date().toISOString()), 'EX', 30).catch(() => undefined);
  }, 10_000);
  logger.info('AI worker started (queues: ai-commentary, ai-summary)');

  const shutdown = async () => {
    clearInterval(heartbeat);
    if (batchTimer) clearTimeout(batchTimer);
    await Promise.all([commentaryWorker.close(), summaryWorker.close()]);
    await prisma.$disconnect().catch(() => undefined);
    await publisher.quit().catch(() => undefined);
    await metricsRedis.quit().catch(() => undefined);
    process.exit(0);
  };
  process.on('SIGINT', shutdown);
  process.on('SIGTERM', shutdown);
}

main().catch((err) => {
  logger.fatal({ err: err?.message }, 'Worker failed to start');
  process.exit(1);
});
