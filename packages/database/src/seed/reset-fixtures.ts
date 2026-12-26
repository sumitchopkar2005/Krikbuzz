/**
 * Development utility: remove every non-demo match (fixtures and their cycles,
 * deliveries, statistics) so the seed can recreate them. The `demo` match and
 * its full history are never touched.
 *
 * Run: pnpm db:reset-fixtures -- --yes
 */
import { prisma } from '../client';

async function main(): Promise<void> {
  if (!process.argv.includes('--yes')) {
    console.error('Refusing to delete fixtures without --yes. The demo match is never deleted.');
    process.exitCode = 1;
    return;
  }
  if (process.env.NODE_ENV === 'production' && process.env.ALLOW_FIXTURE_RESET !== 'true') {
    console.error('Refusing to reset fixtures in production (set ALLOW_FIXTURE_RESET=true to override).');
    process.exitCode = 1;
    return;
  }
  const result = await prisma.match.deleteMany({ where: { publicId: { not: 'demo' } } });

  console.log(
    `[seed] Removed ${result.count} non-demo match(es). The demo match was not touched. Run pnpm db:seed to recreate fixtures.`,
  );
}

main()
  .catch((error) => {
    console.error('[seed] Reset failed:', error);
    process.exitCode = 1;
  })
  .finally(async () => {
    await prisma.$disconnect();
  });
