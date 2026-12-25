import { defineConfig } from '@playwright/test'
export default defineConfig({
  testDir: './tests',
  testMatch: '*.spec.ts',
  workers: 1,
  timeout: 60000,
  use: {
    baseURL: process.env.TEST_URL || 'http://localhost:5173',
    channel: process.env.CI ? undefined : 'chrome',
    viewport: { width: 1440, height: 920 },
  },
  webServer: process.env.TEST_URL
    ? undefined
    : {
        command: 'npm run dev',
        url: 'http://localhost:5173/api/me',
        reuseExistingServer: !process.env.CI,
        timeout: 90000,
      },
})
