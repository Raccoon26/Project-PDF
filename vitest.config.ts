import { defineConfig } from 'vitest/config';
export default defineConfig({
  test: {
    pool: process.env.PDFNEKO_VITEST_POOL === 'threads' ? 'threads' : 'forks',
    maxWorkers: 2,
    include: [
      'packages/**/*.test.{ts,tsx}',
      'tests/integration/**/*.test.ts',
      'tests/security/**/*.test.ts',
    ],
    environment: 'node',
    restoreMocks: true,
    benchmark: { include: ['tests/performance/**/*.bench.ts'] },
  },
});
