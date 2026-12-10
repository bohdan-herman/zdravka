import { SyncEntity, type PullQuery, type PullResponse } from '@zdravka/contracts';
import { z } from 'zod';
import { ApiError } from '../../http/errors.ts';
import { can, findMembership } from '../auth/policies.ts';
import type { AuthContext } from '../auth/session.ts';
import type { Tx } from '../db/request-context.ts';
import { toChange } from './rows.ts';

const purgedRow = z.object({ purged: z.boolean() });

/** Only on the refusal path: a camp the retention purge deleted (G-5). */
async function campPurged(tx: Tx, campId: string): Promise<boolean> {
  const rows = await tx.$queryRaw<unknown[]>`select app.camp_purged(${campId}::uuid) as purged`;
  return purgedRow.parse(rows[0]).purged;
}

/**
 * `GET /sync/pull` (ADR-0008): changes after the device's cursor, in commit
 * order. RLS hides medic-only changes from leaders. A device that saw an
 * older membership epoch must start over (`409 resync`), so a demoted medic's
 * phone drops what it may no longer hold. A purged camp answers `410 gone`
 * (architecture § 8.4); both make the phone wipe the camp.
 */
export async function pullChanges(
  tx: Tx,
  ctx: AuthContext,
  query: z.output<typeof PullQuery>,
): Promise<PullResponse> {
  const member = await findMembership(tx, ctx, query.campId);
  if (!member || !can(member.role, 'sync.pull')) {
    if (await campPurged(tx, query.campId)) throw new ApiError(410, 'gone', 'This camp was deleted');
    throw new ApiError(403, 'forbidden', 'Not allowed in this camp');
  }
  if (query.cursor > 0 && query.epoch !== member.syncEpoch) {
    throw new ApiError(409, 'resync', 'Membership changed; pull again from the start');
  }
  const rows = await tx.syncChange.findMany({
    where: { campId: query.campId, seq: { gt: BigInt(query.cursor) } },
    orderBy: { seq: 'asc' },
    take: query.limit + 1,
    select: { seq: true, entity: true, rowId: true, op: true, payload: true },
  });
  const page = rows.slice(0, query.limit);
  const last = page.at(-1);
  return {
    // Every captured table has a contract entity; an unknown one is a bug, not something to skip.
    changes: page.map((row) => toChange({ ...row, entity: SyncEntity.parse(row.entity) })),
    nextCursor: last ? Number(last.seq) : query.cursor,
    hasMore: rows.length > query.limit,
    epoch: member.syncEpoch,
    role: member.role,
    userId: ctx.userId,
    serverTime: new Date().toISOString(),
  };
}
