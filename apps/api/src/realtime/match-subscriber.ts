import { prisma } from '@krikbuzz/database';
import { logger } from '../logger';
import { redisService } from '../services/redis';
import { generateCommentary } from '../services/ai';
import { matchEventChannel } from '../services/event-publisher';
import { settleOver } from '../modules/predictions/predictions.controller';
import { notifyWicket } from '../modules/push/push.service';

let started = false;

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
      const matchRow = await prisma.match.findFirst({ where: { OR: [{ publicId }, { id: publicId }] }, select: { id: true } });
      const internalMatchId = matchRow?.id || publicId;
      // idempotent commentary
      try {
        const existing = await prisma.aICommentary.findUnique({ where: { matchId_seq: { matchId: internalMatchId, seq: evt.seq } } }).catch(() => null);
        if (!existing) {
          const text = await generateCommentary(evt.ball);
          await prisma.aICommentary.create({
            data: { matchId: internalMatchId, cycleId: evt.cycleId, seq: evt.seq, text, source: process.env.AI_API_KEY ? 'ai' : 'fallback' },
          }).catch(() => undefined);
          // publish commentary event
          await redisService.publish(matchEventChannel(publicId), {
            type: 'commentary.created',
            matchId: publicId,
            seq: evt.seq,
            text,
          });
        }
      } catch (e) {
        logger.warn({ err: (e as Error).message }, 'commentary generation failed');
      }
      // push notification on wicket (committed ball only)
      try {
        if (evt.ball.isWicket) {
          await notifyWicket(evt.ball, publicId);
        }
      } catch (e) {
        logger.warn({ err: (e as Error).message }, 'wicket push failed');
      }
      // settle predictions if over completed
      try {
        if (evt.ball.ballInOver === 6) {
          await settleOver(publicId, evt.cycleId, evt.ball.innings, evt.ball.over);
        }
      } catch (e) {
        logger.warn({ err: (e as Error).message }, 'settlement via subscriber failed');
      }
      // innings summary if match completed or innings ended
      // (left as best-effort; implemented in AI module separately if time)
    });
    logger.info('Match subscriber started');
  } catch (e) {
    logger.warn({ err: (e as Error).message }, 'Match subscriber failed to start');
  }
}
