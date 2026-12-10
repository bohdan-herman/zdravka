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

/** What a valid parent link may reach: one child of one camp (db/rls.sql `app.parent_scope`). */
export type ParentScope = { linkId: string; campId: string; childId: string };

/**
 * The parent-link variant of `withRequestContext`: the token's hash is
 * resolved by `app.resolve_parent_link` (unknown, revoked and expired links
 * look the same: 401, no oracle), then the link becomes the transaction's
 * actor and RLS scopes every query to its child.
 */
export async function withParentLink<T>(
  prisma: AppPrismaClient,
  tokenHash: Uint8Array<ArrayBuffer>,
  fn: (tx: Tx, scope: ParentScope) => Promise<T>,
  onInvalid: () => Error,
): Promise<T> {
  return prisma.$transaction(async (tx) => {
    const rows = await tx.$queryRaw<{ link_id: string; camp_id: string; child_id: string }[]>`
      select link_id::text, camp_id::text, child_id::text from app.resolve_parent_link(${tokenHash})`;
    const row = rows[0];
    if (!row) throw onInvalid();
    const scope = {
      linkId: Uuid.parse(row.link_id),
      campId: Uuid.parse(row.camp_id),
      childId: Uuid.parse(row.child_id),
    };
    await tx.$executeRaw`select set_config('app.parent_link_id', ${scope.linkId}, true)`;
    return fn(tx, scope);
  }, REQUEST_TX_OPTIONS);
}
