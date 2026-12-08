/**
 * Test bindings that override `vars` and `.dev.vars`, so tests never depend on
 * a developer's local secrets. The secret is a test-only value.
 */
export const TEST_BINDINGS = {
  APP_ENV: 'development',
  PUBLIC_BASE_URL: 'http://localhost:8787',
  BETTER_AUTH_URL: 'http://localhost:8787',
  BETTER_AUTH_SECRET: 'test-only-secret-0123456789abcdef0123456789abcdef',
} as const;
