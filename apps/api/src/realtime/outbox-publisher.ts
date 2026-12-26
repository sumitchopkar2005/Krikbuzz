import { prisma } from '@krikbuzz/database';
import { logger } from '../logger';
import { redisService } from '../services/redis';
import { matchEventChannel } from '../services/event-publisher';

const MAX_ATTEMPTS = 10;
const BATCH_SIZE = 50;
let timer: NodeJS.Timeout | null = null;
let running = false;

/**
 * Recover transactional outbox rows that were never published (for example after
 * a Redis or API interruption). Uses FOR UPDATE SKIP LOCKED so multiple API
 * replicas can run this safely without publishing the same row twice.
 */
export async function drainOutboxOnce(): Promise<{ published: number; failed: number }> {
  let published = 0;
  let failed = 0;
  if (!redisService.enabled) return { published, failed };
  try {
    await prisma.$transaction(async (tx) => {
      const rows = await tx.$queryRaw<Array<{ id: string; payload: any; attempts: number }>>`
        SELECT id, payload, attempts
        FROM "OutboxEvent"
        WHERE "publishedAt" IS NULL
          AND attempts < ${MAX_ATTEMPTS}
          AND "createdAt" < now() - interval '1 second'
        ORDER BY "createdAt" ASC
        LIMIT ${BATCH_SIZE}
        FOR UPDATE SKIP LOCKED
      `;
      for (const row of rows) {
        const payload = row.payload as any;
        const matchId = payload?.matchId;
        if (!matchId) {
          await tx.outboxEvent.update({
            where: { id: row.id },
            data: { lastError: 'Missing matchId in payload', attempts: { increment: 1 } },
          });
          failed += 1;
          continue;
        }
        const ok = await redisService.publish(matchEventChannel(matchId), payload);
        if (ok) {
          await tx.outboxEvent.update({ where: { id: row.id }, data: { publishedAt: new Date() } });
          published += 1;
        } else {
          await tx.outboxEvent.update({
            where: { id: row.id },
            data: { attempts: { increment: 1 }, lastError: 'Redis publish unavailable' },
          });
          failed += 1;
        }
      }
    });
  } catch (e: any) {
    logger.warn({ err: e?.message }, 'Outbox recovery pass failed');
  }
  return { published, failed };
}

export function startOutboxPublisher(intervalMs = 3000): void {
  if (timer) return;
  timer = setInterval(async () => {
    if (running) return;
    running = true;
    try {
      await drainOutboxOnce();
    } finally {
      running = false;
    }
  }, intervalMs);
  timer.unref?.();
  logger.info({ intervalMs }, 'Outbox recovery publisher started');
}
