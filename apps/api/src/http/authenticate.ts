import { Hono, type Context } from 'hono';
import { createMiddleware } from 'hono/factory';
import { createAuth } from '../server/auth/auth.ts';
import { withPrisma } from '../server/db/client.ts';
import { resolveAuthContext } from '../server/auth/session.ts';
import { withRequestContext, type Tx } from '../server/db/request-context.ts';
import { ApiError } from './errors.ts';
import { clientNetwork } from './network.ts';
import { enforceLimit } from './rate-limit.ts';
import type { AppEnv } from './types.ts';

/**
 * Staff routes: a verified Better Auth session or 401. Rate limited per IP
 * before the session lookup (floods never reach the database) and per user
 * after it (T-18). A request without a resolved actor never opens a
 * transaction.
 */
export const requireSession = createMiddleware<AppEnv>(async (c, next) => {
  await enforceLimit(c.env.RL_API, `net:${clientNetwork(c)}`);
  const auth = createAuth(c.get('prisma'), c.get('config'));
  const ctx = await resolveAuthContext(auth, c.req.raw.headers);
  if (!ctx) throw new ApiError(401, 'unauthorized', 'Sign in first');
  await enforceLimit(c.env.RL_API, `user:${ctx.userId}`);
  c.set('auth', ctx);
  await next();
});

/** Runs data-layer work for the signed-in member in the request transaction (ADR-0004). */
export function asMember<T>(c: Context<AppEnv>, fn: (tx: Tx) => Promise<T>): Promise<T> {
  return withRequestContext(c.get('prisma'), { kind: 'member', userId: c.get('auth').userId }, fn);
}

/** A router whose every route needs a staff session. */
export function staffRouter() {
  return new Hono<AppEnv>().use(withPrisma, requireSession);
}
