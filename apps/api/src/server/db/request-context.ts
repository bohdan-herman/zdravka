import { z } from 'zod';
import type { Prisma } from '../../generated/prisma/client.ts';
import type { AppPrismaClient } from './client.ts';

/**
 * Who the database work runs for. RLS policies read the matching
 * transaction-local setting (`app.user_id` or `app.parent_link_id`, db/rls.sql § 3).
 */
export type Actor = { kind: 'member'; userId: string } | { kind: 'parent'; parentLinkId: string };

export type Tx = Prisma.TransactionClient;

const Uuid = z.uuid();

/** BEGIN/COMMIT plus the actor setting must fit well inside the Worker's request budget. */
export const REQUEST_TX_OPTIONS = { maxWait: 2_000, timeout: 5_000 } as const;

/**
 * Runs `fn` in ONE interactive transaction whose first statement sets the actor
 * with `set_config(…, true)` — transaction-local, so it is gone at COMMIT or
 * ROLLBACK and never reaches the next request on a pooled connection
 * (Hyperdrive pools in transaction mode). All data-layer queries of a request
 * use the `tx` passed to `fn`; nothing runs outside it.
 */
export async function withRequestContext<T>(
  prisma: AppPrismaClient,
  actor: Actor,
  fn: (tx: Tx) => Promise<T>,
): Promise<T> {
  // Validate before opening the transaction: a malformed id never reaches Postgres.
  const setting =
    actor.kind === 'member'
      ? { name: 'app.user_id', value: Uuid.parse(actor.userId) }
      : { name: 'app.parent_link_id', value: Uuid.parse(actor.parentLinkId) };

  return prisma.$transaction(async (tx) => {
    await tx.$executeRaw`select set_config(${setting.name}, ${setting.value}, true)`;
    return fn(tx);
  }, REQUEST_TX_OPTIONS);
}
