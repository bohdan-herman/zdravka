import { defineConfig } from 'vitest/config';

/**
 * Node unit tests of the shared packages and build scripts. The API runs its
 * own Vitest projects inside workerd (apps/api/vitest*.config.ts) and the
 * mobile app uses jest-expo.
 */
export default defineConfig({
  test: {
    name: 'unit',
    environment: 'node',
    include: [
      'packages/*/src/**/*.test.ts',
      'apps/web/scripts/**/*.test.ts',
      'apps/web/src/**/*.test.ts',
      'scripts/**/*.test.ts',
    ],
  },
});
