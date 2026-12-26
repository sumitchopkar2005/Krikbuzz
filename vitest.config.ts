import { fileURLToPath } from 'node:url';
import { defineConfig } from 'vitest/config';

const resolvePath = (relativePath: string): string => fileURLToPath(new URL(relativePath, import.meta.url));

export default defineConfig({
  resolve: {
    alias: {
      '@krikbuzz/cricket-engine': resolvePath('./packages/cricket-engine/src/index.ts'),
      '@krikbuzz/database': resolvePath('./packages/database/src/index.ts'),
      '@krikbuzz/contracts': resolvePath('./packages/contracts/src/index.ts'),
      '@krikbuzz/shared': resolvePath('./packages/shared/src/index.ts'),
    },
  },
  test: {
    environment: 'node',
    include: ['tests/unit/**/*.test.ts', 'tests/integration/**/*.test.ts', 'tests/contract/**/*.test.ts'],
    setupFiles: ['tests/setup/env.ts'],
    globalSetup: ['tests/setup/global-setup.ts'],
    fileParallelism: false,
    testTimeout: 30_000,
    hookTimeout: 90_000,
  },
});
