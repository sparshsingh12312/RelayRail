import { defineConfig, devices } from '@playwright/test';

export default defineConfig({
  testDir: 'tests',
  timeout: 60_000,
  retries: 1,
  reporter: [['list']],
  use: {
    baseURL: process.env.BASE_URL ?? 'https://main.d2wrkiyyy4mi4c.amplifyapp.com',
    ...devices['iPhone 13'],
    defaultBrowserType: 'chromium',
    trace: 'off',
  },
});
