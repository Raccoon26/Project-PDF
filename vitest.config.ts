import { defineConfig } from 'vitest/config';
export default defineConfig({
  test: {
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
