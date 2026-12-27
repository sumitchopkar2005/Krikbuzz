import { prisma } from '@krikbuzz/database';
import { logger } from '../logger';
import { redisService } from '../services/redis';

import { matchEventChannel } from '../services/event-publisher';
import { settleOver } from '../modules/predictions/predictions.controller';
import { notifyWicket } from '../modules/push/push.service';
import { enqueueCommentary, enqueueSummary } from '../services/ai-queue';

let started = false;

// Pub/Sub is transient. Reconcile missing jobs from committed storage after outages.
async function recoverJobs() {
  const missing = await prisma.$queryRaw<Array<{id:string;publicId:string;cycleId:string;seq:number}>>`
    SELECT m.id,m."publicId",b."cycleId",b.seq FROM "Ball" b
    JOIN "Match" m ON m.id=b."matchId"
    WHERE NOT EXISTS (SELECT 1 FROM "AICommentary" c WHERE c."matchId"=m.id AND c.seq=b.seq)
    AND b."createdAt" < now() - interval '10 seconds'
    ORDER BY b."createdAt" DESC LIMIT 50`;
  for (const b of missing) await enqueueCommentary(b.publicId,b.id,b.cycleId,b.seq);
  const ended = await prisma.$queryRaw<Array<{id:string;publicId:string;cycleId:string;inningsNumber:number}>>`
    SELECT m.id,m."publicId",i."cycleId",i."inningsNumber" FROM "Innings" i
    JOIN "Match" m ON m.id=i."matchId"
    WHERE i.status='COMPLETED' AND NOT EXISTS
      (SELECT 1 FROM "AIInningsSummary" s WHERE s."cycleId"=i."cycleId" AND s.innings=i."inningsNumber")
    ORDER BY i."completedAt" DESC LIMIT 10`;
  for (const i of ended) await enqueueSummary(i.publicId,i.id,i.cycleId,i.inningsNumber);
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
  let busy = false;
  setInterval(async () => {
    if (busy) return;
    busy = true;
    try {
      if (await redisService.setIfAbsent('krikbuzz:ai:recover', 12)) await recoverJobs();
    } catch { logger.warn('AI reconciliation unavailable'); }
    finally { busy = false; }
  }, 15000).unref();
  try {
    const Redis = (await import('ioredis')).default;
    const sub = new Redis(process.env.REDIS_URL || 'redis://127.0.0.1:6379');
    sub.on('error', (e: any) => logger.warn({ err: e?.message }, 'match-subscriber redis error'));
    const matchId = process.env.SIMULATOR_MATCH_ID || 'demo';
    await sub.psubscribe(matchEventChannel('*'));
    sub.on('pmessage', async (_pattern: string, _ch: string, message: string) => {
      let evt: any;
      try { evt = JSON.parse(message); } catch { return; }
      if (evt.type !== 'ball.created' || !evt.ball || !evt.seq) return;
      const publicId = evt.matchId || matchId;
      const matchRow = await prisma.match.findFirst({
        where: { OR: [{ publicId }, { id: publicId }] },
        select: { id: true },
      }).catch(() => null);
      if (!matchRow) return;
      const internalMatchId = matchRow.id;

      // Durable, idempotent commentary job. Live ball broadcast already happened.
      try {
        const existing = await prisma.aICommentary.findUnique({
          where: { matchId_seq: { matchId: internalMatchId, seq: evt.seq } },
        }).catch(() => null);
        if (!existing) {
          const queued = await enqueueCommentary(publicId, internalMatchId, evt.cycleId, evt.seq);
          if (!queued) logger.warn('Commentary awaiting reconciliation');
        }
      } catch (e) {
        logger.warn({ err: (e as Error).message }, 'commentary scheduling failed');
      }

      // Push notification on wicket (committed ball only, deduplicated across instances).
      try {
        if (evt.ball.isWicket) {
          const key = `push:wicket:${publicId}:${evt.seq}`;
          const acquired = await redisService.setIfAbsent(key, 3600);
          if (acquired) {
            const result = await notifyWicket(evt.ball, publicId);
            for (const [field,count] of Object.entries(result)) {
              if (count) await redisService.hincrby('krikbuzz:ai:metrics','push_' + field,count);
            }
          }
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
