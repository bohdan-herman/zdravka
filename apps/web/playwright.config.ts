import { defineConfig, devices } from '@playwright/test';

/**
 * E2E against the real Worker (`wrangler dev` serves the static export and
 * its `_headers`), so CSP and security headers are the deployed ones. The
 * parent API is routed per test for deterministic states.
 */
export default defineConfig({
  testDir: './e2e',
  fullyParallel: true,
  forbidOnly: Boolean(process.env['CI']),
  retries: process.env['CI'] ? 1 : 0,
  use: {
    baseURL: 'http://localhost:8787',
    locale: 'cs-CZ',
    timezoneId: 'Europe/Prague',
    trace: 'retain-on-failure',
  },
  projects: [
    { name: 'phone', use: { ...devices['Pixel 7'] } },
    { name: 'desktop', use: { ...devices['Desktop Chrome'] } },
  ],
  webServer: {
    command: 'pnpm --dir ../.. dev:api',
    url: 'http://localhost:8787/api/v1/health',
    reuseExistingServer: !process.env['CI'],
    timeout: 180_000,
  },
});
