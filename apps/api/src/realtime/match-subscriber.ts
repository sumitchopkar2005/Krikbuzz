import { prisma } from '@krikbuzz/database';
import { logger } from '../logger';
import { redisService } from '../services/redis';
import { generateCommentary } from '../services/ai';
import { matchEventChannel } from '../services/event-publisher';
import { settleOver } from '../modules/predictions/predictions.controller';
import { notifyWicket } from '../modules/push/push.service';
import { enqueueCommentary, enqueueSummary } from '../services/ai-queue';

let started = false;

async function inlineCommentary(publicId: string, internalMatchId: string, cycleId: string, seq: number, ball: any): Promise<void> {
  const existing = await prisma.aICommentary.findUnique({
    where: { matchId_seq: { matchId: internalMatchId, seq } },
  }).catch(() => null);
  if (existing) return;
  const text = await generateCommentary(ball);
  const source = process.env.AI_API_KEY || process.env.GROQ_API_KEY || process.env.GEMINI_API_KEY ? 'ai' : 'fallback';
  await prisma.aICommentary.create({
    data: { matchId: internalMatchId, cycleId, seq, text, source },
  }).catch(() => undefined);
  await redisService.publish(matchEventChannel(publicId), {
    type: 'commentary.created',
    matchId: publicId,
    seq,
    text,
    source,
  });
}

async function maybeEnqueueSummaries(publicId: string, internalMatchId: string, cycleId: string, matchRow: { id: string } | null): Promise<void> {
  if (!matchRow) return;
  const cycle = await prisma.matchCycle.findUnique({ where: { id: cycleId }, select: { id: true } }).catch(() => null);
  if (!cycle) return;
  const inningsRows = await prisma.innings.findMany({
    where: { cycleId },
    select: { inningsNumber: true, status: true },
  });
  for (const innings of inningsRows) {
    if (innings.status !== 'COMPLETED') continue;
    const existing = await prisma.aIInningsSummary.findUnique({
      where: { cycleId_innings: { cycleId, innings: innings.inningsNumber } },
    }).catch(() => null);
    if (!existing) {
      const queued = await enqueueSummary(publicId, internalMatchId, cycleId, innings.inningsNumber);
      if (!queued) {
        logger.info({ matchId: publicId, innings: innings.inningsNumber }, 'Summary queue unavailable; completion recorded');
      }
    }
  }
}

export async function startMatchSubscriber(): Promise<void> {
  if (started) return;
  started = true;
  if (!redisService.enabled) return;
  try {
    const Redis = (await import('ioredis')).default;
    const sub = new Redis(process.env.REDIS_URL || 'redis://127.0.0.1:6379');
    sub.on('error', (e: any) => logger.warn({ err: e?.message }, 'match-subscriber redis error'));
    const matchId = process.env.SIMULATOR_MATCH_ID || 'demo';
    await sub.subscribe(matchEventChannel(matchId));
    sub.on('message', async (_ch: string, message: string) => {
      let evt: any;
      try { evt = JSON.parse(message); } catch { return; }
      if (evt.type !== 'ball.created' || !evt.ball || !evt.seq) return;
      const publicId = evt.matchId || matchId;
      const matchRow = await prisma.match.findFirst({
        where: { OR: [{ publicId }, { id: publicId }] },
        select: { id: true },
      });
      const internalMatchId = matchRow?.id || publicId;

      // Durable, idempotent commentary job. Live ball broadcast already happened.
      try {
        const existing = await prisma.aICommentary.findUnique({
          where: { matchId_seq: { matchId: internalMatchId, seq: evt.seq } },
        }).catch(() => null);
        if (!existing) {
          const queued = await enqueueCommentary(publicId, internalMatchId, evt.cycleId, evt.seq);
          if (!queued) await inlineCommentary(publicId, internalMatchId, evt.cycleId, evt.seq, evt.ball);
        }
      } catch (e) {
        logger.warn({ err: (e as Error).message }, 'commentary scheduling failed');
      }

      // Push notification on wicket (committed ball only, deduplicated across instances).
      try {
        if (evt.ball.isWicket) {
          const key = `push:wicket:${publicId}:${evt.seq}`;
          const acquired = await redisService.setIfAbsent(key, 3600);
          if (acquired) await notifyWicket(evt.ball, publicId);
        }
      } catch (e) {
        logger.warn({ err: (e as Error).message }, 'wicket push failed');
      }

      // Settle predictions when an over completes (idempotent).
      try {
        if (evt.ball.ballInOver === 6) {
          await settleOver(publicId, evt.cycleId, evt.ball.innings, evt.ball.over);
        }
      } catch (e) {
        logger.warn({ err: (e as Error).message }, 'settlement via subscriber failed');
      }

      // Durable innings summary job when a committed innings is complete.
      try {
        await maybeEnqueueSummaries(publicId, internalMatchId, evt.cycleId, matchRow);
      } catch (e) {
        logger.warn({ err: (e as Error).message }, 'summary scheduling failed');
      }
    });
    logger.info('Match subscriber started');
  } catch (e) {
    logger.warn({ err: (e as Error).message }, 'Match subscriber failed to start');
  }
}
