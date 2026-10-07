import { defineConfig } from '@playwright/test';
import base from './playwright.config';
export default defineConfig({
  ...base,
  testDir: './tests/performance',
  testMatch: 'viewer.benchmark.ts',
  fullyParallel: false,
  workers: 1,
  timeout: 120_000,
});
