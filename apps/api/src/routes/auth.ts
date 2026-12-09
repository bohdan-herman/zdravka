import { Hono } from 'hono';
import { clientNetworkHash } from '../http/network.ts';
import { rateLimitByNetwork } from '../http/rate-limit.ts';
import type { AppEnv } from '../http/types.ts';
import { createAuth } from '../server/auth/auth.ts';
import { withPrisma } from '../server/db/client.ts';
import { claimSignUp } from '../server/security/network-quota.ts';

/**
 * Better Auth endpoints (ADR-0006), mounted at /api/auth. Sign-in has its
 * own strict limit; every endpoint also counts against RL_API per network
 * (L-11); a network creates a bounded number of anonymous accounts a day (N-2).
 */
export const authRoutes = new Hono<AppEnv>()
  .use(
    '/sign-in/*',
    rateLimitByNetwork((env) => env.RL_AUTH),
  )
  .use(
    '*',
    rateLimitByNetwork((env) => env.RL_API),
  )
  .use('*', withPrisma)
  .post('/sign-in/anonymous', async (c, next) => {
    await claimSignUp(c.get('prisma'), await clientNetworkHash(c));
    await next();
  })
  .on(['GET', 'POST'], '*', (c) => createAuth(c.get('prisma'), c.get('config')).handler(c.req.raw));
