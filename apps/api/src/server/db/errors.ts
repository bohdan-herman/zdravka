import { Prisma } from '../../generated/prisma/client.ts';

/**
 * A unique-constraint violation, from a model query (P2002) or from a raw
 * query (P2010 carrying the Postgres SQLSTATE 23505).
 */
export function isUniqueViolation(error: unknown): boolean {
  if (!(error instanceof Prisma.PrismaClientKnownRequestError)) return false;
  if (error.code === 'P2002') return true;
  return error.code === 'P2010' && error.meta?.['code'] === '23505';
}
