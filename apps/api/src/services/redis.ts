import { createClient } from 'redis';
import { env } from '../config/env';
import { logger } from '../logger';

type RedisClient = ReturnType<typeof createClient>;

export interface RedisHealth {
  ok: boolean;
  enabled: boolean;
  latencyMs: number | null;
  error?: string;
}

function withTimeout<T>(promise: Promise<T>, ms: number): Promise<T> {
  return new Promise<T>((resolvePromise, reject) => {
    const timer = setTimeout(() => reject(new Error(`Timed out after ${ms}ms`)), ms);
    timer.unref?.();
    promise.then(
      (value) => {
        clearTimeout(timer);
        resolvePromise(value);
      },
      (error) => {
        clearTimeout(timer);
        reject(error);
      },
    );
  });
}

/**
 * Redis is an accelerator and message bus, never the source of truth.
 * Delivery history, sequence numbers and engine state live in PostgreSQL.
 * If Redis is unavailable the API keeps serving reads and writes from Postgres.
 */
class RedisService {
  private client: RedisClient | null = null;
  private connectPromise: Promise<void> | null = null;
  private lastError: string | null = null;

  get enabled(): boolean {
    return env.REDIS_ENABLED && Boolean(env.REDIS_URL);
  }

  async connect(): Promise<void> {
    if (!this.enabled) {
      logger.info('Redis disabled by configuration; continuing without Redis');
      return;
    }
    if (this.client?.isReady) return;
    if (this.connectPromise) return this.connectPromise;

    this.connectPromise = (async () => {
      try {
        const client = createClient({
          url: env.REDIS_URL,
          socket: {
            connectTimeout: 3000,
            reconnectStrategy: (retries) => Math.min(250 * (retries + 1), 5000),
          },
        });
        client.on('error', (error: Error) => {
          this.lastError = error.message;
          logger.warn({ err: error.message }, 'Redis client error');
        });
        client.on('ready', () => {
          this.lastError = null;
          logger.info('Redis connected');
        });
        await client.connect();
        this.client = client;
      } catch (error) {
        this.lastError = error instanceof Error ? error.message : 'Redis connection failed';
        logger.warn({ err: this.lastError }, 'Redis unavailable; API will run without it');
      } finally {
        this.connectPromise = null;
      }
    })();
    return this.connectPromise;
  }

  async reserve(script: string, keys: string[], args: number[]): Promise<boolean> {
    const client = this.readyClient();
    if (!client) return false;
    try {
      return (await withTimeout(client.eval(script, { keys, arguments: args.map(String) }), 1500)) === 1;
    } catch {
      return false;
    }
  }

  private readyClient(): RedisClient | null {
    return this.client && this.client.isReady ? this.client : null;
  }

  async ping(): Promise<RedisHealth> {
    if (!this.enabled) return { ok: false, enabled: false, latencyMs: null, error: 'Redis is disabled' };
    const client = this.readyClient();
    if (!client) {
      return { ok: false, enabled: true, latencyMs: null, error: this.lastError ?? 'Redis is not connected' };
    }
    const started = Date.now();
    try {
      await withTimeout(client.ping(), 1500);
      return { ok: true, enabled: true, latencyMs: Date.now() - started };
    } catch (error) {
      return {
        ok: false,
        enabled: true,
        latencyMs: null,
        error: error instanceof Error ? error.message : 'Redis ping failed',
      };
    }
  }

  /** Publish a JSON message to a channel. Returns false when Redis is unavailable. */
  async publish(channel: string, payload: unknown): Promise<boolean> {
    const client = this.readyClient();
    if (!client) return false;
    try {
      await withTimeout(client.publish(channel, JSON.stringify(payload)), 1500);
      return true;
    } catch (error) {
      this.lastError = error instanceof Error ? error.message : 'Redis publish failed';
      logger.warn({ err: this.lastError, channel }, 'Redis publish failed');
      return false;
    }
  }

  async setJson(key: string, value: unknown, ttlSeconds: number): Promise<boolean> {
    const client = this.readyClient();
    if (!client) return false;
    try {
      await client.set(key, JSON.stringify(value), { EX: ttlSeconds });
      return true;
    } catch {
      return false;
    }
  }

  /** Set a key only if it does not exist. Used for cross-instance idempotency. */
  async setIfAbsent(key: string, ttlSeconds: number): Promise<boolean> {
    const client = this.readyClient();
    if (!client) return false;
    try {
      const result = await client.set(key, '1', { NX: true, EX: ttlSeconds });
      return result === 'OK';
    } catch {
      return false;
    }
  }

  /** Atomic sliding-window rate limiter (Redis sorted set). Returns null when Redis is unavailable. */
  async slidingWindowLimit(key: string, windowMs: number, max: number): Promise<{ allowed: boolean; count: number } | null> {
    const client = this.readyClient();
    if (!client) return null;
    try {
      const member = `${Date.now()}-${Math.random().toString(36).slice(2)}`;
      const script = `
        local key = KEYS[1]
        local clock = redis.call('TIME')
        local now = tonumber(clock[1])*1000 + math.floor(tonumber(clock[2])/1000)
        local window = tonumber(ARGV[1])
        local max = tonumber(ARGV[2])
        local member = ARGV[3]
        redis.call('ZREMRANGEBYSCORE', key, '-inf', now - window)
        local count = redis.call('ZCARD', key)
        if count >= max then
          return max + 1
        end
        redis.call('ZADD', key, now, member)
        redis.call('PEXPIRE', key, window)
        return count + 1
      `;
      const result = await client.eval(script, { keys: [key], arguments: [String(windowMs), String(max), member] });
      const count = Number(result);
      return { allowed: count <= max, count };
    } catch {
      return null;
    }
  }

  async incr(key: string, ttlSeconds: number): Promise<number | null> {
    const client = this.readyClient();
    if (!client) return null;
    try {
      const val = await client.incr(key);
      if (val === 1) await client.expire(key, ttlSeconds);
      return val;
    } catch {
      return null;
    }
  }

  async hincrby(key: string, field: string, by = 1): Promise<number | null> {
    const client = this.readyClient();
    if (!client) return null;
    try {
      return await client.hIncrBy(key, field, by);
    } catch {
      return null;
    }
  }

  async hgetall(key: string): Promise<Record<string, string>> {
    const client = this.readyClient();
    if (!client) return {};
    try {
      return await client.hGetAll(key);
    } catch {
      return {};
    }
  }

  async getJson<T>(key: string): Promise<T | null> {
    const client = this.readyClient();
    if (!client) return null;
    try {
      const raw = await client.get(key);
      return raw ? (JSON.parse(raw) as T) : null;
    } catch {
      return null;
    }
  }

  async close(): Promise<void> {
    const client = this.client;
    this.client = null;
    if (client) {
      try {
        await withTimeout(client.quit(), 2000);
      } catch {
        try {
          await client.disconnect();
        } catch {
          // ignore
        }
      }
    }
  }
}

export const redisService = new RedisService();
