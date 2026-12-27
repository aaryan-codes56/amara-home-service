import { defineConfig } from '@playwright/test';

const port = 5199;

export default defineConfig({
  testDir: 'e2e',
  timeout: 30_000,
  forbidOnly: Boolean(process.env.CI),
  use: { baseURL: `http://localhost:${port}`, trace: 'retain-on-failure', actionTimeout: 5_000, timezoneId: 'America/New_York' },
  webServer: {
    // Runs the built app on its own empty database, so tests never touch your local data.
    command: 'npm run build && NODE_ENV=production node server/index.js',
    env: { PORT: String(port), DATA_DIR: 'memory://', REQUESTS_PER_MINUTE: '5000', VITE_CLERK_PUBLISHABLE_KEY: '' },
    url: `http://localhost:${port}/api/health`,
    timeout: 60_000,
  },
});
