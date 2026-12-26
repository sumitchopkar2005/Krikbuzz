import { Client } from 'pg';
import { loadRootEnv } from '@krikbuzz/database';
import { env } from './config';
import { logger } from './runtime';

const LEADER_LOCK_SQL = `SELECT pg_try_advisory_lock(hashtextextended('krikbuzz:simulator:leader', 0)) AS acquired`;
const LEADER_UNLOCK_SQL = `SELECT pg_advisory_unlock(hashtextextended('krikbuzz:simulator:leader', 0)) AS released`;

/**
 * Simulator leadership is a PostgreSQL session-level advisory lock held on a
 * dedicated connection. Only one simulator replica can hold it, so duplicate
 * replicas never generate competing deliveries. If the leader crashes, its
 * connection closes and PostgreSQL releases the lock for the next replica.
 */
export class SimulatorLeader {
  private client: Client | null = null;
  private keepalive: NodeJS.Timeout | null = null;
  private onLost: (reason: string) => void = () => undefined;

  async tryAcquire(): Promise<boolean> {
    loadRootEnv();
    const client = new Client({ connectionString: env.DATABASE_URL, connectionTimeoutMillis: 5000 });
    client.on('error', (error) => {
      this.onLost(`leader connection error: ${error.message}`);
    });
    client.on('end', () => {
      this.onLost('leader connection ended');
    });
    await client.connect();
    const result = await client.query<{ acquired: boolean }>(LEADER_LOCK_SQL);
    const acquired = Boolean(result.rows[0]?.acquired);
    if (!acquired) {
      await client.end().catch(() => undefined);
      return false;
    }
    this.client = client;
    this.keepalive = setInterval(() => {
      void client.query('SELECT 1').catch((error: Error) => this.onLost(`keepalive failed: ${error.message}`));
    }, 15_000);
    this.keepalive.unref();
    return true;
  }

  onLeadershipLost(callback: (reason: string) => void): void {
    this.onLost = callback;
  }

  async release(): Promise<void> {
    if (this.keepalive) {
      clearInterval(this.keepalive);
      this.keepalive = null;
    }
    const client = this.client;
    this.client = null;
    if (!client) return;
    try {
      await client.query(LEADER_UNLOCK_SQL);
      logger.info('Released simulator leadership lock');
    } catch (error) {
      logger.warn({ err: error instanceof Error ? error.message : String(error) }, 'Failed to release leadership lock');
    }
    await client.end().catch(() => undefined);
  }
}
