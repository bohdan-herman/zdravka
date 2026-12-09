import { describe, expect, it } from 'vitest';
import { Prisma } from '../../generated/prisma/client.ts';
import { isTransactionUnavailable, isUniqueViolation } from './errors.ts';

const known = (code: string, meta?: Record<string, unknown>) =>
  new Prisma.PrismaClientKnownRequestError('x', { code, clientVersion: '7', ...(meta ? { meta } : {}) });

/** The shape @prisma/adapter-pg gives a failed raw query. */
const rawFailure = (originalCode: string) =>
  known('P2010', {
    driverAdapterError: { name: 'DriverAdapterError', cause: { originalCode, kind: 'postgres' } },
  });

describe('isUniqueViolation', () => {
  it('recognises model and raw-query unique violations', () => {
    expect(isUniqueViolation(known('P2002'))).toBe(true);
    expect(isUniqueViolation(rawFailure('23505'))).toBe(true);
  });

  it('rejects other failures', () => {
    expect(isUniqueViolation(rawFailure('42501'))).toBe(false);
    expect(isUniqueViolation(known('P2010'))).toBe(false);
    expect(isUniqueViolation(known('P2010', { code: '23505' }))).toBe(false);
    expect(isUniqueViolation(Object.assign(new Error('x'), { code: '23505' }))).toBe(false);
  });
});

describe('isTransactionUnavailable', () => {
  it('recognises a transaction that timed out or could not start', () => {
    expect(isTransactionUnavailable(known('P2028'))).toBe(true);
  });

  it('rejects other failures', () => {
    expect(isTransactionUnavailable(known('P2010'))).toBe(false);
    expect(isTransactionUnavailable(Object.assign(new Error('x'), { code: 'P2028' }))).toBe(false);
  });
});
