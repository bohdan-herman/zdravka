import { cloudflareTest } from '@cloudflare/vitest-plugin';
import { defineProject } from 'vitest/config';
import { TEST_BINDINGS } from './vitest.shared.ts';

/** API tests inside workerd, no database (run by `pnpm test`). */
export default defineProject({
  plugins: [
    cloudflareTest({ wrangler: { configPath: './wrangler.jsonc' }, miniflare: { bindings: TEST_BINDINGS } }),
  ],
  test: {
    name: 'api',
    include: ['src/**/*.test.ts'],
    exclude: ['src/**/*.integration.test.ts'],
  },
});
