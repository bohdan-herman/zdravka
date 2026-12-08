import { PrismaPg } from '@prisma/adapter-pg';
import { createMiddleware } from 'hono/factory';
import { PrismaClient } from '../../generated/prisma/client.ts';
import type { AppEnv } from '../../http/types.ts';

/**
 * Workers cannot share sockets between requests, so every request gets its own
 * client over Hyperdrive (role zdravka_app, ADR-0004) and closes it after the
 * response.
 */
export function createPrismaClient(connectionString: string): PrismaClient {
  return new PrismaClient({ adapter: new PrismaPg({ connectionString }) });
}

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
