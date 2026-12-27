import { existsSync } from 'node:fs';
import { resolve } from 'node:path';
import dotenv from 'dotenv';
import { z } from 'zod';

function loadEnvFiles(): void {
  const candidates = [
    resolve(process.cwd(), '.env'),
    resolve(process.cwd(), '../../.env'),
    resolve(__dirname, '../../../../.env'),
    resolve(__dirname, '../../../.env'),
  ];
  const seen = new Set<string>();
  for (const file of candidates) {
    if (seen.has(file)) continue;
    seen.add(file);
    if (existsSync(file)) dotenv.config({ path: file, override: false });
  }
}

loadEnvFiles();

const booleanString = (defaultValue: 'true' | 'false') =>
  z
    .enum(['true', 'false'])
    .default(defaultValue)
    .transform((value) => value === 'true');

const envSchema = z.object({
  NODE_ENV: z.enum(['development', 'test', 'production']).default('development'),
  HOST: z.string().default('127.0.0.1'),
  // API_PORT is the canonical variable. PORT is accepted as a fallback when it is a valid port.
  API_PORT: z.coerce.number().int().min(1).max(65535).default(4000),
  DATABASE_URL: z.string().min(1, 'DATABASE_URL is required'),
  REDIS_URL: z.string().default('redis://127.0.0.1:6379'),
  REDIS_ENABLED: booleanString('true'),
  JWT_SECRET: z.string().min(32, 'JWT_SECRET must be at least 32 characters'),
  JWT_ACCESS_TTL_SECONDS: z.coerce.number().int().min(60).max(86_400).default(900),
  REFRESH_TOKEN_TTL_DAYS: z.coerce.number().int().min(1).max(365).default(30),
  BCRYPT_ROUNDS: z.coerce.number().int().min(10).max(14).default(12),
  WEB_ORIGIN: z.string().url().default('http://localhost:3000')
    .transform((value) => value.replace(/\/+$/, ''))
    .refine((value) => /^https?:\/\//.test(value) && new URL(value).origin === value, 'Expected a web origin without a path'),
  LOG_LEVEL: z.enum(['fatal', 'error', 'warn', 'info', 'debug', 'trace', 'silent']).default('info'),
  SIMULATOR_INTERVAL_MS: z.coerce.number().int().min(250).max(3000).default(2500),
  ALLOW_SIMULATOR_PAUSE: booleanString('false'),
  COOKIE_SECURE: booleanString('false'),
  AUTH_RATE_LIMIT_MAX: z.coerce.number().int().min(1).max(10_000).default(30),
  AUTH_RATE_LIMIT_WINDOW_MINUTES: z.coerce.number().int().min(1).max(1440).default(15),
  APP_VERSION: z.string().default('1.1.0'),
});

export type AppEnv = z.infer<typeof envSchema>;

function parseEnv(): AppEnv {
  // Treat empty strings (common in shell and CI environments) as "not set".
  const sanitized: Record<string, string | undefined> = Object.fromEntries(
    Object.entries(process.env).map(([key, value]) => [key, value === '' ? undefined : value]),
  );
  if (sanitized.API_PORT === undefined && sanitized.PORT && sanitized.PORT !== '0') {
    sanitized.API_PORT = sanitized.PORT;
  }
  if (sanitized.RENDER === 'true' && sanitized.NODE_ENV === 'production') {
    if (!sanitized.WEB_ORIGIN?.startsWith('https://')) throw new Error('Render requires an HTTPS WEB_ORIGIN');
    sanitized.COOKIE_SECURE = 'true';
    sanitized.HOST = '0.0.0.0';
    if (sanitized.PORT) sanitized.API_PORT = sanitized.PORT;
  }
  const result = envSchema.safeParse(sanitized);
  if (!result.success) {
    const details = result.error.issues.map((issue) => `${issue.path.join('.')}: ${issue.message}`);

    console.error(`[config] Invalid environment configuration:\n- ${details.join('\n- ')}`);
    throw new Error('Invalid environment configuration');
  }
  return result.data;
}

export const env: AppEnv = parseEnv();

export const isProduction = env.NODE_ENV === 'production';
export const isTest = env.NODE_ENV === 'test';

/**
 * Pausing the automatic simulator is a development-only control. In evaluation
 * and production environments the public demo must always stay live.
 */
export const isSimulatorPauseAllowed = !isProduction && env.ALLOW_SIMULATOR_PAUSE;

export const DEV_JWT_SECRET_PLACEHOLDER = 'krikbuzz-local-demo-secret-change-me-0123456789abcdef';
