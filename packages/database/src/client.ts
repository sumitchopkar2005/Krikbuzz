import { PrismaClient } from '@prisma/client';
import { loadRootEnv } from './env';

loadRootEnv();

/**
 * Process-wide Prisma client. The connection pool is created lazily and the
 * client is reused across hot reloads in development.
 */
const globalForPrisma = globalThis as unknown as { __krikbuzzPrisma?: PrismaClient };

export const prisma: PrismaClient =
  globalForPrisma.__krikbuzzPrisma ??
  new PrismaClient({
    log: process.env.PRISMA_LOG_QUERIES === 'true' ? ['query', 'warn', 'error'] : ['warn', 'error'],
  });

if (process.env.NODE_ENV !== 'production') {
  globalForPrisma.__krikbuzzPrisma = prisma;
}

export async function disconnectDatabase(): Promise<void> {
  await prisma.$disconnect();
}
