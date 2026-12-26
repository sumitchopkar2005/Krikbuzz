import { spawnSync } from 'node:child_process';
import { applyTestEnv } from './test-env';

/**
 * Vitest global setup: apply migrations to the dedicated test database, then
 * truncate every table and seed the deterministic base fixtures.
 */
export default async function globalSetup(): Promise<void> {
  const databaseUrl = applyTestEnv();

  const migrate = spawnSync('pnpm', ['db:migrate'], {
    cwd: process.cwd(),
    env: { ...process.env, DATABASE_URL: databaseUrl },
    shell: true,
    encoding: 'utf8',
  });
  if (migrate.status !== 0) {
    throw new Error(
      `prisma migrate deploy failed against the test database (exit ${migrate.status}).\n${migrate.stdout ?? ''}\n${migrate.stderr ?? ''}`,
    );
  }

  const fixtures = await import('../helpers/fixtures');
  try {
    await fixtures.resetDatabase();
    await fixtures.seedBaseFixtures();
  } finally {
    await fixtures.disconnectTestDatabase();
  }
}
