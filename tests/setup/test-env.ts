import { existsSync } from 'node:fs';
import { resolve } from 'node:path';
import dotenv from 'dotenv';

/**
 * Resolve the dedicated test database URL and force every setting that makes
 * tests deterministic and isolated. Shared by the Vitest setup file and the
 * global setup (which runs in its own process).
 */
export function applyTestEnv(): string {
  const rootEnv = resolve(process.cwd(), '.env');
  if (existsSync(rootEnv)) dotenv.config({ path: rootEnv, override: false });

  let databaseUrl = process.env.TEST_DATABASE_URL;
  if (!databaseUrl) {
    const base = process.env.DATABASE_URL;
    if (!base) throw new Error('DATABASE_URL or TEST_DATABASE_URL must be set to run the tests');
    const url = new URL(base);
    url.pathname = '/krikbuzz_test';
    databaseUrl = url.toString();
  }

  process.env.NODE_ENV = 'test';
  process.env.DATABASE_URL = databaseUrl;
  process.env.TEST_DATABASE_URL = databaseUrl;
  process.env.REDIS_ENABLED = 'false';
  process.env.REDIS_URL = process.env.REDIS_URL || 'redis://127.0.0.1:6379';
  process.env.JWT_SECRET = process.env.JWT_SECRET || 'krikbuzz-test-secret-0123456789abcdef0123456789abcdef';
  process.env.JWT_ACCESS_TTL_SECONDS = '900';
  process.env.REFRESH_TOKEN_TTL_DAYS = '30';
  process.env.BCRYPT_ROUNDS = '10';
  process.env.AUTH_RATE_LIMIT_MAX = '10000';
  process.env.AUTH_RATE_LIMIT_WINDOW_MINUTES = '15';
  process.env.ALLOW_SIMULATOR_PAUSE = 'true';
  process.env.LOG_LEVEL = 'silent';
  process.env.API_PORT = '4999';
  delete process.env.PORT;
  process.env.WEB_ORIGIN = process.env.WEB_ORIGIN || 'http://localhost:3000';
  process.env.COOKIE_SECURE = 'false';
  // Tests must never call a real LLM provider, even when the developer's .env has credentials.
  // Use empty strings (not delete): dotenv with override:false will not replace existing keys.
  process.env.AI_API_KEY = '';
  process.env.GROQ_API_KEY = '';
  process.env.GEMINI_API_KEY = '';
  process.env.AI_PROVIDER = 'groq';
  process.env.AI_MODEL = '';
  process.env.AI_BASE_URL = '';

  return databaseUrl;
}
