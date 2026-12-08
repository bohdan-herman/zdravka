import { PrismaPg } from '@prisma/adapter-pg';
import { env } from 'cloudflare:test';
import { PrismaClient } from '../generated/prisma/client.ts';

/**
 * A client over the local Hyperdrive binding (Docker Postgres as zdravka_app).
 * `max: 1` pins every query to one pooled connection, so a test can prove what
 * the next transaction on the SAME connection sees.
 */
export function testPrisma(max = 1): PrismaClient {
  return new PrismaClient({
    adapter: new PrismaPg({ connectionString: env.HYPERDRIVE.connectionString, max }),
  });
}
