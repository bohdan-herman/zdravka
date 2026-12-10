import { createMiddleware } from 'hono/factory';
import { errorJson } from './errors.ts';
import type { AppEnv } from './types.ts';

const SAFE_METHODS = new Set(['GET', 'HEAD', 'OPTIONS']);

/**
 * CSRF guard for browser callers (docs/02-architecture.md § 9): a mutating
 * request that carries an `Origin` must come from the app's own origin. The
 * mobile app sends no `Origin`; its bearer token is never sent automatically.
 */
export const sameOriginMutations = createMiddleware<AppEnv>(async (c, next) => {
  const origin = c.req.header('origin');
  if (!SAFE_METHODS.has(c.req.method) && origin !== undefined) {
    if (origin !== new URL(c.get('config').PUBLIC_BASE_URL).origin) {
      return errorJson(c, 403, 'forbidden', 'Cross-origin request rejected');
    }
  }
  await next();
});
