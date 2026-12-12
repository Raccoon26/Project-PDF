import { defineConfig } from '@playwright/test';
import { join } from 'node:path';
export default defineConfig({
  ...(process.env.PDFNEKO_DEV_ROOT
    ? {
        outputDir: join(
          process.env.PDFNEKO_DEV_ROOT,
          'test-output',
          'playwright',
          process.env.PDFNEKO_DEV_SESSION ?? 'default',
        ),
      }
    : {}),
  testDir: './tests/e2e',
  fullyParallel: true,
  forbidOnly: !!process.env.CI,
  failOnFlakyTests: true,
  retries: process.env.CI ? 1 : 0,
  // Each browser independently budgets PDF workers from device hints. Avoid
  // multiplying that budget on Windows development hosts; hosted Linux stays at two.
  workers: process.platform === 'win32' ? 1 : 2,
  use: {
    baseURL: 'http://127.0.0.1:4321',
    browserName: 'chromium',
    launchOptions: process.env.PLAYWRIGHT_CHROMIUM_EXECUTABLE_PATH
      ? { executablePath: process.env.PLAYWRIGHT_CHROMIUM_EXECUTABLE_PATH }
      : {},
    ...(process.env.PDFNEKO_CONTROL_AUDIT === '1'
      ? {
          trace: {
            mode: 'on',
            snapshots: false,
            screenshots: false,
            sources: false,
          },
        }
      : {}),
  },
  webServer: [
    {
      command: 'node scripts/serve-static.mjs apps/web/dist 4321',
      url: 'http://127.0.0.1:4321/en/',
      reuseExistingServer: false,
    },
    {
      command: 'node scripts/serve-static.mjs apps/desktop/dist 1420',
      url: 'http://127.0.0.1:1420',
      reuseExistingServer: false,
    },
  ],
});
