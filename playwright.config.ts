import { tmpdir } from 'node:os';
import path from 'node:path';
import { defineConfig, devices } from '@playwright/test';

const PORT = 4310;

// Runs against the production build (`npm run build` first), on its own database.
export default defineConfig({
  testDir: 'e2e',
  workers: 1,
  forbidOnly: Boolean(process.env.CI),
  retries: process.env.CI ? 1 : 0,
  reporter: process.env.CI ? [['github'], ['html', { open: 'never' }]] : 'list',
  use: {
    baseURL: `http://localhost:${PORT}`,
    trace: 'retain-on-failure',
  },
  projects: [{ name: 'chromium', use: { ...devices['Desktop Chrome'] } }],
  webServer: {
    // Fresh demo data on every run.
    command:
      'npm run db:deploy -w @certtrack/server && node apps/server/dist/seed.mjs && node apps/server/dist/index.mjs',
    url: `http://localhost:${PORT}/health`,
    reuseExistingServer: false,
    timeout: 60_000,
    env: {
      NODE_ENV: 'test',
      PORT: String(PORT),
      DATABASE_URL:
        process.env.E2E_DATABASE_URL ??
        'postgresql://certtrack:certtrack@localhost:5439/certtrack_e2e',
      JWT_SECRET: 'e2e-secret-that-is-at-least-32-characters',
      UPLOAD_DIR: path.join(tmpdir(), 'certtrack-e2e-uploads'),
      CLIENT_DIST: 'apps/client/dist',
    },
  },
});
