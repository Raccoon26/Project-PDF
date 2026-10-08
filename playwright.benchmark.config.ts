import { defineConfig } from '@playwright/test';
import base from './playwright.config';
export default defineConfig({
  ...base,
  testDir: './tests/performance',
  testMatch: '*.benchmark.ts',
  fullyParallel: false,
  workers: 1,
  timeout: 120_000,
});
