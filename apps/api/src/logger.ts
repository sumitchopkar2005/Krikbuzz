import pino from 'pino';
import { env, isProduction, isTest } from './config/env';

export const logger = pino({
  level: isTest ? 'silent' : env.LOG_LEVEL,
  base: { service: 'krikbuzz-api', env: env.NODE_ENV },
  redact: {
    paths: [
      'req.headers.authorization',
      'req.headers.cookie',
      'res.headers["set-cookie"]',
      'password',
      'passwordHash',
      'newPassword',
      'currentPassword',
      'refreshToken',
      'token',
      'tokenHash',
      'secret',
      '*.password',
      '*.refreshToken',
      '*.token',
    ],
    censor: '[redacted]',
  },
  transport:
    !isProduction && !isTest
      ? {
          target: 'pino-pretty',
          options: { colorize: true, translateTime: 'HH:MM:ss', ignore: 'pid,hostname,service,env' },
        }
      : undefined,
});
