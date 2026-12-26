import { env, DEV_JWT_SECRET_PLACEHOLDER, isProduction } from './config/env';
import { logger } from './logger';
import { createApp, logStartupBanner } from './app';
import { redisService } from './services/redis';
import { disconnectDatabase, prisma } from '@krikbuzz/database';
import { attachWebSocketServer } from './realtime/ws-server';
import { startMatchSubscriber } from './realtime/match-subscriber';
import { startOutboxPublisher } from './realtime/outbox-publisher';

async function main(): Promise<void> {
  if (isProduction && env.JWT_SECRET === DEV_JWT_SECRET_PLACEHOLDER) {
    logger.warn('JWT_SECRET is the local demo placeholder. Set a unique secret before exposing this API.');
  }

  // Connect Redis in the background; the API serves traffic even if Redis is down.
  void redisService.connect();

  const app = createApp();
  const server = app.listen(env.API_PORT, env.HOST, () => {
    logStartupBanner(env.API_PORT, env.HOST);
  });

  attachWebSocketServer(server);
  void startMatchSubscriber();
  startOutboxPublisher();

  // Bound resource usage so a traffic burst degrades gracefully instead of
  // exhausting memory or file descriptors.
  server.timeout = 30_000;
  server.requestTimeout = 30_000;
  server.headersTimeout = 10_000;
  server.keepAliveTimeout = 5_000;
  server.maxRequestsPerSocket = 0;

  let shuttingDown = false;
  const shutdown = async (signal: string): Promise<void> => {
    if (shuttingDown) return;
    shuttingDown = true;
    logger.info({ signal }, 'Shutting down API gracefully');

    const forceTimer = setTimeout(() => {
      logger.error('Graceful shutdown timed out; forcing exit');
      process.exit(1);
    }, 10_000);
    forceTimer.unref();

    server.close((error) => {
      if (error) logger.error({ err: error }, 'Error while closing HTTP server');
    });
    try {
      await redisService.close();
    } catch (error) {
      logger.warn({ err: error }, 'Error closing Redis');
    }
    try {
      await prisma.$disconnect();
    } catch (error) {
      logger.warn({ err: error }, 'Error disconnecting database');
    }
    clearTimeout(forceTimer);
    logger.info('Shutdown complete');
    process.exit(0);
  };

  process.on('SIGINT', () => void shutdown('SIGINT'));
  process.on('SIGTERM', () => void shutdown('SIGTERM'));
  process.on('unhandledRejection', (reason) => {
    logger.error({ err: reason }, 'Unhandled promise rejection');
  });
  process.on('uncaughtException', (error) => {
    logger.fatal({ err: error }, 'Uncaught exception');
    void shutdown('uncaughtException');
  });
}

main().catch(async (error) => {
  logger.fatal({ err: error }, 'Failed to start API');
  await disconnectDatabase().catch(() => undefined);
  process.exit(1);
});
