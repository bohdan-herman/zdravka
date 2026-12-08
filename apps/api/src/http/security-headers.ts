import { COMMON_SECURITY_HEADERS } from '@zdravka/contracts';
import { createMiddleware } from 'hono/factory';
import type { AppEnv } from './types.ts';

/**
 * Headers on every API response. The API returns JSON only, so the CSP allows
 * nothing; health data is never cached anywhere (docs/02-architecture.md § 10).
 */
export const API_SECURITY_HEADERS = {
  ...COMMON_SECURITY_HEADERS,
  'Content-Security-Policy':
    "default-src 'none'; frame-ancestors 'none'; base-uri 'none'; form-action 'none'",
  'Cache-Control': 'no-store',
} as const satisfies Record<string, string>;

export const securityHeaders = createMiddleware<AppEnv>(async (c, next) => {
  await next();
  for (const [name, value] of Object.entries(API_SECURITY_HEADERS)) c.res.headers.set(name, value);
});
