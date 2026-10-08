import { defineConfig } from '@playwright/test';
export default defineConfig({
  testDir: './tests/e2e',
  fullyParallel: true,
  forbidOnly: !!process.env.CI,
  retries: process.env.CI ? 1 : 0,
  workers: 2,
  use: {
    baseURL: 'http://127.0.0.1:4321',
    browserName: 'chromium',
    launchOptions: process.env.PLAYWRIGHT_CHROMIUM_EXECUTABLE_PATH
      ? { executablePath: process.env.PLAYWRIGHT_CHROMIUM_EXECUTABLE_PATH }
      : {},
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
