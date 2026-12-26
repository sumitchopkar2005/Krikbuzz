import pino from 'pino';
import { env, isProduction } from './config';

export const logger = pino({
  level: env.NODE_ENV === 'test' ? 'silent' : env.LOG_LEVEL,
  base: { service: 'krikbuzz-simulator', env: env.NODE_ENV },
  redact: {
    paths: ['DATABASE_URL', 'REDIS_URL', '*.password', '*.token'],
    censor: '[redacted]',
  },
  transport:
    !isProduction && env.NODE_ENV !== 'test'
      ? {
          target: 'pino-pretty',
          options: { colorize: true, translateTime: 'HH:MM:ss', ignore: 'pid,hostname,service,env' },
        }
      : undefined,
});
