import { PrismaClient } from '@prisma/client';
import { loadRootEnv } from './env';

loadRootEnv();

/**
 * Append connection-pool tuning to the database URL when the caller did not set
 * it explicitly. Keeps the pool from being the bottleneck under concurrent load
 * while staying inside Postgres' max_connections budget.
 */
function withPoolParams(url: string | undefined): string | undefined {
  if (!url) return url;
  try {
    const parsed = new URL(url);
    if (!parsed.searchParams.has('connection_limit')) {
      parsed.searchParams.set('connection_limit', '20');
    }
    if (!parsed.searchParams.has('pool_timeout')) {
      parsed.searchParams.set('pool_timeout', '30');
    }
    return parsed.toString();
  } catch {
    return url;
  }
}

const databaseUrl = withPoolParams(process.env.DATABASE_URL);

/** Process-wide Prisma client. The connection pool is created lazily and the
 * client is reused across hot reloads in development.
 */
const globalForPrisma = globalThis as unknown as { __krikbuzzPrisma?: PrismaClient };

export const prisma: PrismaClient =
  globalForPrisma.__krikbuzzPrisma ??
  new PrismaClient({
    datasources: { db: { url: databaseUrl } },
    log: process.env.PRISMA_LOG_QUERIES === 'true' ? ['query', 'warn', 'error'] : ['warn', 'error'],
  });

if (process.env.NODE_ENV !== 'production') {
  globalForPrisma.__krikbuzzPrisma = prisma;
}

export async function disconnectDatabase(): Promise<void> {
  await prisma.$disconnect();
}
