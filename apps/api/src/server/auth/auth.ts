import { betterAuth } from 'better-auth';
import { prismaAdapter } from 'better-auth/adapters/prisma';
import { anonymous, bearer } from 'better-auth/plugins';
import type { RuntimeConfig } from '../../config.ts';
import type { PrismaClient } from '../../generated/prisma/client.ts';

const DAY_SECONDS = 24 * 60 * 60;

/**
 * Better Auth for staff devices (ADR-0006): anonymous accounts (no e-mail, no
 * password) and bearer tokens stored in the device's SecureStore. Built per
 * request because the Prisma client is per request on Workers.
 */
export function createAuth(prisma: PrismaClient, config: RuntimeConfig) {
  return betterAuth({
    appName: 'Zdravka',
    baseURL: config.BETTER_AUTH_URL,
    basePath: '/api/auth',
    secret: config.BETTER_AUTH_SECRET,
    trustedOrigins: [config.PUBLIC_BASE_URL],
    database: prismaAdapter(prisma, { provider: 'postgresql' }),
    // Sessions are stored as raw tokens; requiring the HMAC-signed form means a
    // copy of auth.sessions alone cannot be replayed as a bearer token (T-11).
    plugins: [anonymous(), bearer({ requireSignature: true })],
    session: {
      expiresIn: 60 * DAY_SECONDS, // staff stay signed in through a two-week camp offline
      updateAge: DAY_SECONDS, // sliding: extended at most once a day
      cookieCache: { enabled: false }, // a revoked session stops working on the next request
    },
    advanced: {
      database: { generateId: 'uuid' },
      // No IP addresses are stored (data minimisation). This also turns Better
      // Auth's own limiter off; sign-in is limited by the RL_AUTH binding instead.
      ipAddress: { disableIpTracking: true },
    },
    rateLimit: { enabled: false },
    telemetry: { enabled: false },
  });
}

export type Auth = ReturnType<typeof createAuth>;
