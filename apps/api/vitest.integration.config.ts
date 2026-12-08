import { cloudflareTest } from '@cloudflare/vitest-plugin';
import { defineProject } from 'vitest/config';
import { TEST_BINDINGS } from './vitest.shared.ts';

/**
 * API tests inside workerd against the local Docker Postgres as zdravka_app
 * (Hyperdrive localConnectionString). Run by `pnpm test:integration` after
 * `pnpm db:up && pnpm db:deploy`.
 */
export default defineProject({
  plugins: [
    cloudflareTest({ wrangler: { configPath: './wrangler.jsonc' }, miniflare: { bindings: TEST_BINDINGS } }),
  ],
  test: {
    name: 'integration',
    include: ['src/**/*.integration.test.ts'],
    fileParallelism: false,
  },
});
