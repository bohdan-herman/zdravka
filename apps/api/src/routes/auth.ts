import { Hono } from 'hono';
import { rateLimitByIp } from '../http/rate-limit.ts';
import type { AppEnv } from '../http/types.ts';
import { createAuth } from '../server/auth/auth.ts';
import { withPrisma } from '../server/db/client.ts';

/** Better Auth endpoints (ADR-0006), mounted at /api/auth. */
export const authRoutes = new Hono<AppEnv>()
  .use(
    '/sign-in/*',
    rateLimitByIp((env) => env.RL_AUTH),
  )
  .use('*', withPrisma)
  .on(['GET', 'POST'], '*', (c) => createAuth(c.get('prisma'), c.get('config')).handler(c.req.raw));
