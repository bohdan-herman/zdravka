import { createMiddleware } from 'hono/factory';
import { errorJson } from './errors.ts';
import type { AppEnv } from './types.ts';

/**
 * Per-IP limit with a Cloudflare Rate Limiting binding. The client IP is used
 * only as the counter key; it is never logged or stored.
 */
export function rateLimitByIp(pick: (env: Env) => RateLimit) {
  return createMiddleware<AppEnv>(async (c, next) => {
    const key = c.req.header('cf-connecting-ip') ?? 'no-client-ip';
    const { success } = await pick(c.env).limit({ key });
    if (!success) return errorJson(c, 429, 'rate_limited', 'Too many requests');
    await next();
  });
}
