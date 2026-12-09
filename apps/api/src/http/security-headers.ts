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
    "default-src 'none'; frame-ancestors 'none'; base-uri 'none'; form-action 'none'; sandbox",
  'Cache-Control': 'no-store',
} as const satisfies Record<string, string>;

/** A route may send a stricter policy (`private, no-store` on files); anything without no-store is replaced. */
const keepsNoStore = (value: string | null) => value !== null && /(^|,)\s*no-store\s*(,|$)/i.test(value);

export const securityHeaders = createMiddleware<AppEnv>(async (c, next) => {
  await next();
  for (const [name, value] of Object.entries(API_SECURITY_HEADERS)) {
    if (name === 'Cache-Control' && keepsNoStore(c.res.headers.get(name))) continue;
    c.res.headers.set(name, value);
  }
});
