import 'dotenv/config';
import { Worker, type Job } from 'bullmq';
import IORedis from 'ioredis';
import { prisma } from '@krikbuzz/database';
import pino from 'pino';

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
    timeoutMs: Number(process.env.AI_TIMEOUT_MS || 8000),
  };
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

async function llmChat(messages: { role: string; content: string }[], json = false): Promise<string> {
  const cfg = getAIConfig();
  if (!cfg.apiKey) throw new Error('AI_NOT_CONFIGURED');
  await bumpMetric('llm_requests');
  if (cfg.provider === 'gemini') {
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

function fallbackCommentary(ball: any): string {
  const batter = ball.batter?.fullName || 'Batter';
  const bowler = ball.bowler?.fullName || 'Bowler';
  return `${bowler} to ${batter}: ${ball.eventType} for ${ball.totalRuns} run(s). Score ${ball.scoreRuns}/${ball.scoreWickets} after ${ball.scoreOvers} overs.`;
}

let lastCommentaryLlmAt = 0;

async function generateCommentary(ball: any): Promise<{ text: string; source: string }> {
  const cfg = getAIConfig();
  if (!cfg.apiKey) return { text: fallbackCommentary(ball), source: 'fallback' };
  // Free LLM tiers have low quotas. Spend calls on key moments plus a steady
  // sample of ordinary balls, rate-limited by time, so Ask the Match and
  // summaries still have capacity. Everything else uses deterministic fallback.
  const isKeyMoment = Boolean(ball.isWicket) || ball.eventType === 'FOUR' || ball.eventType === 'SIX';
  const everyN = Math.max(1, Number(process.env.AI_COMMENTARY_EVERY_N || 20));
  if (!isKeyMoment && Number(ball.seq) % everyN !== 0) return { text: fallbackCommentary(ball), source: 'fallback' };
  const minIntervalMs = Math.max(0, Number(process.env.AI_MIN_INTERVAL_MS || 30000));
  const now = Date.now();
  if (lastCommentaryLlmAt > 0 && now - lastCommentaryLlmAt < minIntervalMs) {
    return { text: fallbackCommentary(ball), source: 'fallback' };
  }
  lastCommentaryLlmAt = now;
  const facts = `Batter ${ball.batter?.fullName || ball.batterId}, bowler ${ball.bowler?.fullName || ball.bowlerId}, event ${ball.eventType}, runs ${ball.totalRuns}, wicket ${ball.isWicket}, score ${ball.scoreRuns}/${ball.scoreWickets} in ${ball.scoreOvers} overs, over ${ball.over} ball ${ball.ballInOver}.`;
  try {
    const out = await llmChat([
      { role: 'system', content: 'You are a cricket commentator. Write ONE concise sentence (max 20 words) using only the provided committed ball facts. Do not invent details.' },
      { role: 'user', content: facts },
    ]);
    const text = out.trim().slice(0, 200);
    if (!text) return { text: fallbackCommentary(ball), source: 'fallback' };
    return { text, source: 'ai' };
  } catch (e: any) {
    await bumpMetric('llm_failures');
    logger.warn({ err: e?.message }, 'LLM commentary failed; using fallback');
    return { text: fallbackCommentary(ball), source: 'fallback' };
  }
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
  const { text, source } = await generateCommentary(ball);
  try {
    await prisma.aICommentary.create({
      data: { matchId: internalMatchId, cycleId, seq, text, source },
    });
  } catch {
    // Unique constraint: another worker already stored it.
    return;
  }
  await publisher.publish(`krikbuzz:events:match:${matchPublicId}`, JSON.stringify({
    type: 'commentary.created', matchId: matchPublicId, seq, text, source,
  }));
  await bumpMetric(source === 'ai' ? 'commentary_ai' : 'commentary_fallback');
}

function fallbackSummary(facts: { team: string; totalRuns: number; wickets: number; overs: string; topBatter?: string; topBowler?: string }): string[] {
  return [
    `${facts.team} finished on ${facts.totalRuns}/${facts.wickets} in ${facts.overs} overs.`,
    facts.topBatter ? `Top scorer: ${facts.topBatter}.` : 'No individual batting highlight was recorded.',
    facts.topBowler ? `Leading bowler: ${facts.topBowler}.` : 'No individual bowling highlight was recorded.',
  ];
}

async function generateSummary(facts: any): Promise<{ highlights: string[]; source: string }> {
  const cfg = getAIConfig();
  if (!cfg.apiKey) return { highlights: fallbackSummary(facts), source: 'fallback' };
  // Facts deliberately exclude team boundary totals and extras: models repeatedly
  // attributed them to the top scorer. Every number in a highlight must come from here.
  const text = `Team ${facts.team}. Score ${facts.totalRuns}/${facts.wickets} in ${facts.overs} overs. Run rate ${facts.runRate}. Top scorer ${facts.topBatter || 'none'}. Best bowler ${facts.topBowler || 'none'}.`;
  try {
    const out = await llmChat([
      { role: 'system', content: 'You are a cricket analyst. Return JSON only with key "highlights": an array of exactly 3 concise sentences. Use only the provided verified facts. Never add other statistics and never attribute a figure to a different person than the facts state.' },
      { role: 'user', content: text },
    ], true);
    const parsed = JSON.parse(out);
    const arr = Array.isArray(parsed) ? parsed : parsed.highlights;
    if (!Array.isArray(arr) || arr.length < 3) throw new Error('Invalid summary shape');
    const highlights = arr.slice(0, 3).map((item: unknown) => String(item).trim());
    const allowedNumbers = new Set(text.match(/\d+(?:\.\d+)?/g) || []);
    const usedNumbers = highlights.join(' ').match(/\d+(?:\.\d+)?/g) || [];
    if (highlights.some((line: string) => !line)) throw new Error('Empty summary highlight');
    const invented = usedNumbers.filter((n: string) => !allowedNumbers.has(n));
    if (invented.length > 0) throw new Error(`Ungrounded summary numbers: ${invented.join(', ')}`);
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
  const [batters, bowlers, boundaries] = await Promise.all([
    prisma.battingStatistics.findMany({ where: { inningsId: innings.id }, orderBy: { runs: 'desc' }, take: 1 }),
    prisma.bowlingStatistics.findMany({ where: { inningsId: innings.id }, orderBy: [{ wickets: 'desc' }, { runsConceded: 'asc' }], take: 1 }),
    prisma.ball.findMany({ where: { inningsId: innings.id }, select: { eventType: true, totalRuns: true } }),
  ]);
  const topBatterEntry = batters[0];
  const topBowlerEntry = bowlers[0];
  const [topBatterName, topBowlerName] = await Promise.all([
    topBatterEntry ? prisma.player.findUnique({ where: { id: topBatterEntry.playerId }, select: { fullName: true } }) : null,
    topBowlerEntry ? prisma.player.findUnique({ where: { id: topBowlerEntry.playerId }, select: { fullName: true } }) : null,
  ]);
  const facts = {
    team: innings.battingTeam.name,
    totalRuns: innings.totalRuns,
    wickets: innings.wickets,
    overs: `${Math.floor(innings.legalBalls / 6)}.${innings.legalBalls % 6}`,
    runRate: innings.legalBalls > 0 ? (innings.totalRuns * 6 / innings.legalBalls).toFixed(2) : '0.00',
    topBatter: topBatterEntry ? `${topBatterName?.fullName || 'Batter'} ${topBatterEntry.runs} runs` : undefined,
    topBowler: topBowlerEntry ? `${topBowlerName?.fullName || 'Bowler'} ${topBowlerEntry.wickets}/${topBowlerEntry.runsConceded}` : undefined,
    fours: boundaries.filter((b) => b.eventType === 'FOUR').length,
    sixes: boundaries.filter((b) => b.eventType === 'SIX').length,
    extras: innings.wides + innings.noBalls + innings.byes + innings.legByes,
  };
  const { highlights, source } = await generateSummary(facts);
  const stored = { highlights, source };
  try {
    await prisma.aIInningsSummary.create({
      data: { matchId: (await prisma.match.findUnique({ where: { publicId: matchPublicId }, select: { id: true } }))?.id || job.data.internalMatchId, cycleId, innings: inningsNumber, highlights: stored as any },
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
