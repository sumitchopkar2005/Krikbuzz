import { Queue } from 'bullmq';
import { logger } from '../logger';

let commentaryQueue: Queue | null = null;
let summaryQueue: Queue | null = null;

function redisConnection() {
  const url = process.env.REDIS_URL || 'redis://127.0.0.1:6379';
  const parsed = new URL(url);
  return {
    host: parsed.hostname,
    port: Number(parsed.port || 6379),
    ...(parsed.password ? { password: parsed.password } : {}),
    maxRetriesPerRequest: 1,
  };
}

export function getCommentaryQueue(): Queue | null {
  if (process.env.REDIS_ENABLED === 'false') return null;
  if (!commentaryQueue) {
    commentaryQueue = new Queue('ai-commentary', { connection: redisConnection() });
    commentaryQueue.on('error', (err) => logger.warn({ err: err.message }, 'commentary queue error'));
  }
  return commentaryQueue;
}

export function getSummaryQueue(): Queue | null {
  if (process.env.REDIS_ENABLED === 'false') return null;
  if (!summaryQueue) {
    summaryQueue = new Queue('ai-summary', { connection: redisConnection() });
    summaryQueue.on('error', (err) => logger.warn({ err: err.message }, 'summary queue error'));
  }
  return summaryQueue;
}

export async function enqueueCommentary(matchPublicId: string, internalMatchId: string, cycleId: string, seq: number): Promise<boolean> {
  const q = getCommentaryQueue();
  if (!q) return false;
  try {
    await q.add(
      'commentary',
      { matchPublicId, internalMatchId, cycleId, seq },
      {
        jobId: `commentary-${matchPublicId}-${seq}`,
        attempts: 3,
        backoff: { type: 'exponential', delay: 2000 },
        removeOnComplete: 500,
        removeOnFail: 500,
      },
    );
    return true;
  } catch (e: any) {
    logger.warn({ err: e?.message }, 'Failed to enqueue commentary job');
    return false;
  }
}

export async function enqueueSummary(matchPublicId: string, internalMatchId: string, cycleId: string, innings: number): Promise<boolean> {
  const q = getSummaryQueue();
  if (!q) return false;
  try {
    await q.add(
      'summary',
      { matchPublicId, internalMatchId, cycleId, innings },
      {
        jobId: `summary-${matchPublicId}-${cycleId}-${innings}`,
        attempts: 3,
        backoff: { type: 'exponential', delay: 3000 },
        removeOnComplete: 200,
        removeOnFail: 200,
      },
    );
    return true;
  } catch (e: any) {
    logger.warn({ err: e?.message }, 'Failed to enqueue summary job');
    return false;
  }
}
