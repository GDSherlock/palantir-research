import { defineConfig } from '@playwright/test'
export default defineConfig({
  testDir: 'tests',
  testMatch: '**/*.spec.ts',
  workers: 1,
  timeout: 45000,
  use: {
    baseURL: 'http://127.0.0.1:5181',
    browserName: 'chromium',
    viewport: { width: 1536, height: 1024 },
    launchOptions: { channel: process.env.PW_BROWSER || 'chrome' },
  },
  webServer: {
    command: 'npm start',
    url: 'http://127.0.0.1:5181',
    env: { PORT: '5181', DEMO_DB: ':memory:' },
    reuseExistingServer: false,
  },
})
