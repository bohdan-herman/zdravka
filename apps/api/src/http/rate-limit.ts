import { createMiddleware } from 'hono/factory';
import { ApiError, errorJson } from './errors.ts';
import { clientNetwork } from './network.ts';
import type { AppEnv } from './types.ts';

/** Throws 429 when the binding refuses `key`. */
export async function enforceLimit(binding: RateLimit, key: string): Promise<void> {
  const { success } = await binding.limit({ key });
  if (!success) throw new ApiError(429, 'rate_limited', 'Too many requests');
}

/**
 * Per-network limit (IPv4 address or IPv6 /64, N-4) with a Cloudflare Rate
 * Limiting binding. The address is used only as the counter key; it is never
 * logged or stored.
 */
export function rateLimitByNetwork(pick: (env: Env) => RateLimit) {
  return createMiddleware<AppEnv>(async (c, next) => {
    const { success } = await pick(c.env).limit({ key: clientNetwork(c) });
    if (!success) return errorJson(c, 429, 'rate_limited', 'Too many requests');
    await next();
  });
}
