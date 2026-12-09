import { PrismaPg } from '@prisma/adapter-pg';
import { createMiddleware } from 'hono/factory';
import { PrismaClient } from '../../generated/prisma/client.ts';
import type { AppEnv } from '../../http/types.ts';

/**
 * Columns the runtime role may write but never read (column grants in the
 * first migration). Omitted globally so no query — including the RETURNING of
 * an insert — ever asks for them.
 */
const OMIT_SECRETS = {
  campInvite: { tokenHash: true },
  parentLink: { tokenHash: true },
} as const;

/**
 * Workers cannot share sockets between requests, so every request gets its own
 * client over Hyperdrive (role zdravka_app, ADR-0004) and closes it after the
 * response.
 */
export function createPrismaClient(connectionString: string, poolMax?: number) {
  const pool = poolMax === undefined ? { connectionString } : { connectionString, max: poolMax };
  return new PrismaClient({ adapter: new PrismaPg(pool), omit: OMIT_SECRETS });
}

export type AppPrismaClient = ReturnType<typeof createPrismaClient>;

/** Attach a request-scoped Prisma client to routes that need the database. */
export const withPrisma = createMiddleware<AppEnv>(async (c, next) => {
  const prisma = createPrismaClient(c.env.HYPERDRIVE.connectionString);
  c.set('prisma', prisma);
  try {
    await next();
  } finally {
    c.executionCtx.waitUntil(prisma.$disconnect());
  }
});
