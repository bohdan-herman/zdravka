import type { Context } from 'hono';
import { createMiddleware } from 'hono/factory';
import { ApiError, errorJson } from './errors.ts';
import type { AppEnv } from './types.ts';

/** The counter key for anonymous callers. Never logged or stored. */
export function clientIp(c: Context<AppEnv>): string {
  return c.req.header('cf-connecting-ip') ?? 'no-client-ip';
}

/** Throws 429 when the binding refuses `key`. */
export async function enforceLimit(binding: RateLimit, key: string): Promise<void> {
  const { success } = await binding.limit({ key });
  if (!success) throw new ApiError(429, 'rate_limited', 'Too many requests');
}

/**
 * Per-IP limit with a Cloudflare Rate Limiting binding. The client IP is used
 * only as the counter key; it is never logged or stored.
 */
export function rateLimitByIp(pick: (env: Env) => RateLimit) {
  return createMiddleware<AppEnv>(async (c, next) => {
    const { success } = await pick(c.env).limit({ key: clientIp(c) });
    if (!success) return errorJson(c, 429, 'rate_limited', 'Too many requests');
    await next();
  });
}
