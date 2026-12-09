import { betterAuth } from 'better-auth';
import { prismaAdapter } from 'better-auth/adapters/prisma';
import { APIError } from 'better-auth/api';
import { anonymous, bearer } from 'better-auth/plugins';
import type { RuntimeConfig } from '../../config.ts';
import { campsBlockingAccountDeletion } from '../accounts/deletion-guard.ts';
import type { AppPrismaClient } from '../db/client.ts';
import { withRequestContext } from '../db/request-context.ts';

const DAY_SECONDS = 24 * 60 * 60;

/** Error code the app reads from a refused `POST /api/auth/delete-user` (US-22). */
export const LAST_MEDIC_ERROR_CODE = 'LAST_MEDIC';

/**
 * Better Auth for staff devices (ADR-0006): anonymous accounts (no e-mail, no
 * password) and bearer tokens stored in the device's SecureStore. Built per
 * request because the Prisma client is per request on Workers; building it
 * costs well under a millisecond (docs/perf/m1-cpu.md).
 */
export function createAuth(prisma: AppPrismaClient, config: RuntimeConfig) {
  return betterAuth({
    appName: 'Zdravka',
    baseURL: config.BETTER_AUTH_URL,
    basePath: '/api/auth',
    secret: config.BETTER_AUTH_SECRET,
    trustedOrigins: [config.PUBLIC_BASE_URL],
    database: prismaAdapter(prisma, { provider: 'postgresql' }),
    plugins: [
      // The plugin's own deletion endpoint skips the last-medic guard, so it is
      // closed; accounts are deleted through /delete-user below.
      anonymous({ disableDeleteAnonymousUser: true }),
      // Sessions are stored as raw tokens; requiring the HMAC-signed form means a
      // copy of auth.sessions alone cannot be replayed as a bearer token (T-11).
      bearer({ requireSignature: true }),
    ],
    session: {
      expiresIn: 60 * DAY_SECONDS, // staff stay signed in through a two-week camp offline
      updateAge: DAY_SECONDS, // sliding: extended at most once a day
      cookieCache: { enabled: false }, // a revoked session stops working on the next request
      // Anonymous accounts have no password to re-enter, and a 60-day session is
      // rarely "fresh"; deletion is gated by the device's app lock instead.
      freshAge: 0,
    },
    user: {
      deleteUser: {
        enabled: true,
        // US-22: the last medic of an open camp hands over or closes it first.
        beforeDelete: async (user) => {
          const blocking = await withRequestContext(prisma, { kind: 'member', userId: user.id }, (tx) =>
            campsBlockingAccountDeletion(tx, { userId: user.id }),
          );
          if (blocking.length > 0) {
            throw new APIError('CONFLICT', {
              code: LAST_MEDIC_ERROR_CODE,
              message: 'Hand over or close your camps first.',
            });
          }
        },
      },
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
