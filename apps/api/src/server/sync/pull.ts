import { SyncEntity, type PullQuery, type PullResponse } from '@zdravka/contracts';
import type { z } from 'zod';
import { ApiError } from '../../http/errors.ts';
import { authorize } from '../auth/policies.ts';
import type { AuthContext } from '../auth/session.ts';
import type { Tx } from '../db/request-context.ts';
import { toChange } from './rows.ts';

/**
 * `GET /sync/pull` (ADR-0008): changes after the device's cursor, in commit
 * order. RLS hides medic-only changes from leaders. A device that saw an
 * older membership epoch must start over (`409 resync`), so a demoted medic's
 * phone drops what it may no longer hold.
 */
export async function pullChanges(
  tx: Tx,
  ctx: AuthContext,
  query: z.output<typeof PullQuery>,
): Promise<PullResponse> {
  const member = await authorize(tx, ctx, query.campId, 'sync.pull');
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
