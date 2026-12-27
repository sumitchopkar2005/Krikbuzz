import { createClient } from 'redis';
import type { SimulationEventPayload } from '@krikbuzz/database';
import { env } from './config';
import { logger } from './runtime';

/**
 * Publishes committed events to Redis Pub/Sub. Publication is best effort:
 * when Redis is unavailable the event stays unpublished in the PostgreSQL
 * outbox table and the simulator keeps generating deliveries.
 */
export class EventPublisher {
  private client: ReturnType<typeof createClient> | null = null;

  async connect(): Promise<void> {
    if (!env.REDIS_ENABLED) {
      logger.warn('Redis disabled; simulator events will only be written to the outbox');
      return;
    }
    try {
      const client = createClient({
        url: env.REDIS_URL,
        disableOfflineQueue: true,
        socket: {
          connectTimeout: 3000,
          reconnectStrategy: (retries) => Math.min(250 * (retries + 1), 5000),
        },
      });
      client.on('error', (error: Error) => logger.warn({ err: error.message }, 'Redis client error'));
      await client.connect();
      this.client = client;
      logger.info('Redis publisher connected');
    } catch (error) {
      logger.warn(
        { err: error instanceof Error ? error.message : String(error) },
        'Redis unavailable; events stay in outbox',
      );
    }
  }

  async publish(payload: SimulationEventPayload): Promise<void> {
    const client = this.client;
    if (!client || !client.isReady) {
      throw new Error('Redis publisher is not connected (event remains in the outbox)');
    }
    const sent = client.publish(
      `krikbuzz:events:match:${payload.matchId}`,
      JSON.stringify({
        type: payload.type,
        matchId: payload.matchId,
        cycleId: payload.cycleId,
        cycleNumber: payload.cycleNumber,
        seq: payload.seq,
        status: payload.status,
        ball: payload.ball,
        result: payload.result,
        timestamp: payload.timestamp,
      }),
    );
    // A connected but stalled Redis must not hold up the next simulator tick.
    let timer: NodeJS.Timeout | undefined;
    try {
      await Promise.race([sent, new Promise<never>((_,reject)=>{
        timer = setTimeout(()=>reject(new Error('Redis publication timeout')), 500);
      })]);
    } finally { clearTimeout(timer); }
  }

  async close(): Promise<void> {
    if (this.client) {
      try {
        await this.client.quit();
      } catch {
        // ignore
      }
      this.client = null;
    }
  }
}
