import { Hono } from 'hono';
import { rateLimitByIp } from '../http/rate-limit.ts';
import type { AppEnv } from '../http/types.ts';
import { createAuth } from '../server/auth/auth.ts';
import { withPrisma } from '../server/db/client.ts';

/**
 * Better Auth endpoints (ADR-0006), mounted at /api/auth. Sign-in has its
 * own strict limit; every endpoint also counts against RL_API per IP (L-11).
 */
export const authRoutes = new Hono<AppEnv>()
  .use(
    '/sign-in/*',
    rateLimitByIp((env) => env.RL_AUTH),
  )
  .use(
    '*',
    rateLimitByIp((env) => env.RL_API),
  )
  .use('*', withPrisma)
  .on(['GET', 'POST'], '*', (c) => createAuth(c.get('prisma'), c.get('config')).handler(c.req.raw));
