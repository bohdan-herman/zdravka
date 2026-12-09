import { Prisma } from '../../generated/prisma/client.ts';

/**
 * The Postgres SQLSTATE of a failed raw query. With a driver adapter, Prisma
 * reports it as P2010 and keeps the driver's error under
 * `meta.driverAdapterError.cause.originalCode`.
 */
function rawQuerySqlState(error: Prisma.PrismaClientKnownRequestError): string | undefined {
  const adapterError = error.meta?.['driverAdapterError'];
  if (typeof adapterError !== 'object' || adapterError === null || !('cause' in adapterError))
    return undefined;
  const cause = adapterError.cause;
  if (typeof cause !== 'object' || cause === null || !('originalCode' in cause)) return undefined;
  return typeof cause.originalCode === 'string' ? cause.originalCode : undefined;
}

/**
 * A unique-constraint violation, from a model query (P2002) or from a raw
 * query (P2010 carrying the Postgres SQLSTATE 23505).
 */
export function isUniqueViolation(error: unknown): boolean {
  if (!(error instanceof Prisma.PrismaClientKnownRequestError)) return false;
  if (error.code === 'P2002') return true;
  return error.code === 'P2010' && rawQuerySqlState(error) === '23505';
}
