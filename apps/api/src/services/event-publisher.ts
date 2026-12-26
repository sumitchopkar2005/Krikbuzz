import type { SimulationEventPayload } from '@krikbuzz/database';
import { logger } from '../logger';
import { redisService } from './redis';

/** Redis channel naming convention for match events (Phase 2 WebSocket fan-out subscribes here). */
export function matchEventChannel(matchId: string): string {
  return `krikbuzz:events:match:${matchId}`;
}

/**
 * Publish a committed simulation event to Redis Pub/Sub.
 * Throws when Redis is unavailable so the outbox row stays unpublished and can
 * be retried by a future worker (Krikbuzz never loses the event).
 */
export async function publishSimulationEvent(payload: SimulationEventPayload): Promise<void> {
  const published = await redisService.publish(matchEventChannel(payload.matchId), {
    type: payload.type,
    matchId: payload.matchId,
    cycleId: payload.cycleId,
    cycleNumber: payload.cycleNumber,
    seq: payload.seq,
    status: payload.status,
    ball: payload.ball,
    result: payload.result,
    timestamp: payload.timestamp,
  });
  if (!published) {
    throw new Error('Redis publish unavailable (event remains in the outbox)');
  }
  logger.debug({ matchId: payload.matchId, type: payload.type, seq: payload.seq }, 'Published match event');
}
