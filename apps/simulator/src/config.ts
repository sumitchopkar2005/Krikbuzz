import { existsSync } from 'node:fs';
import { resolve } from 'node:path';
import dotenv from 'dotenv';
import { z } from 'zod';

for (const file of [
  resolve(process.cwd(), '.env'),
  resolve(process.cwd(), '../../.env'),
  resolve(__dirname, '../../../../.env'),
  resolve(__dirname, '../../../.env'),
]) {
  if (existsSync(file)) dotenv.config({ path: file, override: false });
}

const booleanString = (defaultValue: 'true' | 'false') =>
  z
    .enum(['true', 'false'])
    .default(defaultValue)
    .transform((value) => value === 'true');

const envSchema = z.object({
  NODE_ENV: z.enum(['development', 'test', 'production']).default('development'),
  DATABASE_URL: z.string().min(1, 'DATABASE_URL is required'),
  REDIS_URL: z.string().default('redis://127.0.0.1:6379'),
  REDIS_ENABLED: booleanString('true'),
  LOG_LEVEL: z.enum(['fatal', 'error', 'warn', 'info', 'debug', 'trace', 'silent']).default('info'),
  SIMULATOR_INTERVAL_MS: z.coerce.number().int().min(250).max(3000).default(2500),
  SIMULATOR_MATCH_ID: z.string().default('demo'),
  SIMULATOR_INSTANCE_ID: z.string().max(80).optional(),
  ALLOW_SIMULATOR_PAUSE: booleanString('false'),
});

const sanitized = Object.fromEntries(
  Object.entries(process.env).map(([key, value]) => [key, value === '' ? undefined : value]),
);
const parsed = envSchema.safeParse(sanitized);
if (!parsed.success) {
  console.error(
    `[simulator] Invalid environment configuration:\n- ${parsed.error.issues.map((i) => `${i.path.join('.')}: ${i.message}`).join('\n- ')}`,
  );
  throw new Error('Invalid simulator environment configuration');
}

export const env = parsed.data;
export const isProduction = env.NODE_ENV === 'production';
/** Pause is a development-only control; production and evaluation always stay live. */
export const isPauseAllowed = !isProduction && env.ALLOW_SIMULATOR_PAUSE;
export const MAX_INTERVAL_MS = 3000;
