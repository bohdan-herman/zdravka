/**
 * Test bindings that override `vars` and `.dev.vars`, so tests never depend on
 * a developer's local secrets. The secret is a test-only value.
 */
export const TEST_BINDINGS = {
  APP_ENV: 'development',
  PUBLIC_BASE_URL: 'http://localhost:8787',
  BETTER_AUTH_URL: 'http://localhost:8787',
  BETTER_AUTH_SECRET: 'test-only-secret-0123456789abcdef0123456789abcdef',
  // Cloudflare's published always-pass Turnstile test secret; siteverify is mocked in tests.
  TURNSTILE_SECRET_KEY: '1x0000000000000000000000000000000AA',
} as const;
