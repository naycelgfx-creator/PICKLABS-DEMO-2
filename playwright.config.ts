import { defineConfig } from '@playwright/test';

// Smoke tests for picklabs.bet. They run against a production build served locally, with every outside
// request answered by an empty reply, so they check the site itself and never depend on a data provider.
export default defineConfig({
  testDir: './tests',
  timeout: 60_000,
  retries: process.env.CI ? 1 : 0,
  reporter: process.env.CI ? [['github'], ['list']] : 'list',
  use: {
    baseURL: 'http://localhost:4173',
    launchOptions: process.env.PW_CHROME ? { executablePath: process.env.PW_CHROME, args: ['--no-sandbox'] } : {},
  },
  webServer: { command: './node_modules/.bin/vite preview --port 4173 --strictPort', url: 'http://localhost:4173', reuseExistingServer: !process.env.CI, timeout: 60_000 },
});
