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

/** A per-actor quota refused by a SQL function (SQLSTATE ZQ001, security M-2). */
export function isQuotaExceeded(error: unknown): boolean {
  return (
    error instanceof Prisma.PrismaClientKnownRequestError &&
    error.code === 'P2010' &&
    rawQuerySqlState(error) === 'ZQ001'
  );
}

/**
 * The interactive transaction could not start in time or ran past its
 * timeout (P2028): the database is busy, so the caller may retry (N-1).
 */
export function isTransactionUnavailable(error: unknown): boolean {
  return error instanceof Prisma.PrismaClientKnownRequestError && error.code === 'P2028';
}
