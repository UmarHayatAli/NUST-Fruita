// End-to-end tests (spec 14.3): a real browser clicks through the real website, API and
// MySQL. Run with:  npm run test:e2e
//   - It starts the API and the web app itself (or reuses them if `npm run dev` is running).
//   - It REBUILDS the demo database first (e2e/global-setup.js), like `npm run db:reset`.
//   - Browser: Playwright's Chromium (install once: npx playwright install chromium), or your
//     own Chrome with  PW_CHANNEL=chrome  (PowerShell: $env:PW_CHANNEL='chrome').
import { defineConfig, devices } from '@playwright/test';

export default defineConfig({
  testDir: 'e2e',
  globalSetup: './e2e/global-setup.js',
  fullyParallel: false, // the flows share one database
  workers: 1,
  retries: process.env.CI ? 1 : 0,
  timeout: 60_000,
  reporter: process.env.CI ? [['list'], ['html', { open: 'never' }]] : 'list',
  use: {
    baseURL: 'http://localhost:5173',
    trace: 'retain-on-failure',
    screenshot: 'only-on-failure',
  },
  projects: [
    {
      name: 'chromium',
      use: { ...devices['Desktop Chrome'], channel: process.env.PW_CHANNEL || undefined },
    },
  ],
  webServer: [
    {
      command: 'npm run start -w server',
      // The flows log in many times from one address; rateLimit.test.js checks the real limit.
      env: { RATE_LIMIT_LOGIN: '1000', RATE_LIMIT_REGISTER: '1000' },
      url: 'http://localhost:4000/api/health',
      reuseExistingServer: !process.env.CI,
      timeout: 60_000,
    },
    {
      command: 'npm run dev -w web',
      url: 'http://localhost:5173',
      reuseExistingServer: !process.env.CI,
      timeout: 60_000,
    },
  ],
});
