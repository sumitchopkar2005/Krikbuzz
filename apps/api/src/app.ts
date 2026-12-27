import cookieParser from 'cookie-parser';
import cors from 'cors';
import express, { type Express } from 'express';
import helmet from 'helmet';
import swaggerUi from 'swagger-ui-express';
import { authRouter } from './modules/auth/auth.routes';
import { usersRouter } from './modules/users/users.controller';
import { matchesRouter } from './modules/matches/matches.routes';
import { predictionsRouter } from './modules/predictions/predictions.routes';
import { chatRouter } from './modules/chat/chat.routes';
import { askRouter } from './modules/ask/ask.routes';
import { pushRouter } from './modules/push/push.routes';
import { analyticsRouter } from './modules/analytics/analytics.routes';
import { teamsRouter } from './modules/teams/teams.routes';
import { playersRouter } from './modules/players/players.routes';
import { adminRouter } from './modules/admin/admin.controller';
import { env, isProduction } from './config/env';
import { errorHandler, notFoundHandler } from './middleware/error';
import { httpLogger, requestContext } from './middleware/request-context';
import { concurrencyGuard } from './middleware/concurrency';
import { openApiSpec } from './openapi/spec';
import { redisService } from './services/redis';
import { logger } from './logger';
import { asyncHandler } from './utils/async-handler';

export function createApp(): Express {
  const app = express();

  app.disable('x-powered-by');
  app.set('trust proxy', 1);

  app.use(
    helmet({
      contentSecurityPolicy: isProduction ? undefined : false,
      crossOriginResourcePolicy: { policy: 'cross-origin' },
    }),
  );

  const allowedOrigins = new Set<string>([env.WEB_ORIGIN]);
  // The local demo is always reachable through localhost and 127.0.0.1.
  allowedOrigins.add('http://localhost:3000');
  allowedOrigins.add('http://127.0.0.1:3000');
  // Same-origin requests behind a proxy or tunnel match the forwarded host.
  app.use((req, _res, next) => {
    const origin = req.headers.origin;
    if (origin && !allowedOrigins.has(origin)) {
      const forwardedHost = String(req.headers['x-forwarded-host'] || req.headers.host || '').split(',')[0]?.trim();
      const forwardedProto = String(req.headers['x-forwarded-proto'] || req.protocol || 'http').split(',')[0]?.trim();
      if (forwardedHost && `${forwardedProto}://${forwardedHost}` === origin) allowedOrigins.add(origin);
    }
    next();
  });
  app.use(
    cors({
      origin: (origin, callback) => {
        if (!origin || allowedOrigins.has(origin)) {
          callback(null, true);
          return;
        }
        callback(null, false);
      },
      credentials: true,
      methods: ['GET', 'POST', 'PATCH', 'PUT', 'DELETE', 'OPTIONS'],
      allowedHeaders: ['Content-Type', 'Authorization', 'X-Request-Id', 'X-Requested-With', 'Idempotency-Key'],
      exposedHeaders: ['X-Request-Id'],
      maxAge: 600,
    }),
  );

  app.use(requestContext);
  app.use(httpLogger);
  app.use(concurrencyGuard);

  // Body size limit protects the API from oversized payloads.
  app.use(express.json({ limit: '100kb' }));
  app.use(cookieParser());

  // --- Required evaluator contracts -------------------------------------
  app.get('/api/health', (_req, res) => {
    res.status(200).json({ status: 'ok' });
  });

  app.get('/api/ready', async (_req, res) => {
    let database = false;
    try {
      await (
        await import('@krikbuzz/database')
      ).prisma.$queryRaw`SELECT 1`;
      database = true;
    } catch {
      database = false;
    }
    const redis = await redisService.ping();
    const ready = database && (!redis.enabled || redis.ok);
    res.status(ready ? 200 : 503).json({
      status: ready ? 'ready' : 'not_ready',
      checks: { database, redis: redis.enabled ? redis.ok : 'disabled' },
      timestamp: new Date().toISOString(),
    });
  });

  // --- Public AI provider availability ----------------------------------
  app.get(
    '/api/ai/status',
    asyncHandler(async (_req, res) => {
      const { getAIStatus } = await import('./services/ai');
      const status = await getAIStatus();
      res.json({
        provider: status.provider,
        model: status.model,
        configured: status.configured,
        available: status.available,
        reason: status.reason,
        cooldownUntil: status.cooldownUntil,
        budgets: {
          total: status.budgets,
          byFeature: status.budgets.byFeature,
        },
      });
    }),
  );

  // --- API documentation ------------------------------------------------
  app.get('/api/openapi.json', (_req, res) => {
    res.status(200).json(openApiSpec);
  });
  app.use('/api/docs', swaggerUi.serve, swaggerUi.setup(openApiSpec, { customSiteTitle: 'Krikbuzz Live API Docs' }));

  // --- Domain routes ----------------------------------------------------
  app.use('/api/auth', authRouter);
  app.use('/api/users', usersRouter);
  app.use('/api/matches', matchesRouter);
  app.use('/api/matches', predictionsRouter);
  app.use('/api/matches', chatRouter);
  app.use('/api/matches', askRouter);
  app.use('/api', pushRouter);
  app.use('/api/matches', analyticsRouter);
  app.use('/api/teams', teamsRouter);
  app.use('/api/players', playersRouter);
  app.use('/api/admin', adminRouter);

  app.use(notFoundHandler);
  app.use(errorHandler);

  return app;
}

export function logStartupBanner(port: number, host: string): void {
  logger.info(
    {
      port,
      host,
      env: env.NODE_ENV,
      pauseAllowed: !isProduction && env.ALLOW_SIMULATOR_PAUSE,
      simulatorIntervalMs: env.SIMULATOR_INTERVAL_MS,
    },
    `Krikbuzz Live API listening on http://${host}:${port}`,
  );
}
