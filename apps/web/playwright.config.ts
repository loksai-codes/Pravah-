import { randomBytes } from 'node:crypto';
import { defineConfig } from '@playwright/test';

const password = process.env.PRAVAH_E2E_PASSWORD ?? randomBytes(24).toString('hex');
process.env.PRAVAH_E2E_PASSWORD = password;
const baseURL = 'http://localhost:3199';

export default defineConfig({
  testDir: './e2e',
  workers: 1,
  timeout: 90_000,
  use: { baseURL },
  webServer: {
    command: 'pnpm exec next dev --port 3199',
    url: baseURL,
    timeout: 120_000,
    env: { AUTH_URL: baseURL, AUTH_SECRET: randomBytes(32).toString('hex'), PRAVAH_E2E_PASSWORD: password },
  },
});
