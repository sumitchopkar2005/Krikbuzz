import { disconnectDatabase } from '@krikbuzz/database';
import { env, isPauseAllowed } from './config';
import { logger } from './runtime';
import { SimulatorDaemon } from './simulator';

async function main(): Promise<void> {
  const daemon = new SimulatorDaemon();
  logger.info(
    {
      intervalMs: env.SIMULATOR_INTERVAL_MS,
      matchId: env.SIMULATOR_MATCH_ID,
      pauseAllowed: isPauseAllowed,
      env: env.NODE_ENV,
    },
    'Starting Krikbuzz Live simulator',
  );

  let stopping = false;
  const shutdown = async (signal: string): Promise<void> => {
    if (stopping) return;
    stopping = true;
    logger.info({ signal }, 'Shutting down simulator');
    await daemon.stop().catch(() => undefined);
    await disconnectDatabase().catch(() => undefined);
    process.exit(0);
  };
  process.on('SIGINT', () => void shutdown('SIGINT'));
  process.on('SIGTERM', () => void shutdown('SIGTERM'));
  process.on('unhandledRejection', (reason) => logger.error({ err: reason }, 'Unhandled rejection'));
  process.on('uncaughtException', (error) => {
    logger.fatal({ err: error }, 'Uncaught exception');
    void shutdown('uncaughtException');
  });

  await daemon.start();
  if (process.exitCode && process.exitCode !== 0) {
    await disconnectDatabase().catch(() => undefined);
  }
}

main().catch(async (error) => {
  logger.fatal({ err: error }, 'Simulator crashed');
  await disconnectDatabase().catch(() => undefined);
  process.exit(1);
});
