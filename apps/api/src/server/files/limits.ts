import { ApiError } from '../../http/errors.ts';
import type { Tx } from '../db/request-context.ts';

/**
 * Upload ceilings (security M-1). A parent link announces a few documents
 * (a certificate, a signature, re-signs); a camp's medics photograph more.
 * Rejected and deleted documents do not count.
 */
export const DOCUMENT_LIMITS = {
  perLink: { count: 6, bytes: 40 * 1024 * 1024 },
  perCamp: { count: 2_000, bytes: 4 * 1024 * 1024 * 1024 },
} as const;

/**
 * Refuses an announcement that would pass the limit. The advisory lock on
 * the scope serialises parallel announcements, so they cannot all pass the
 * count. The `where` must be one the caller can see in full under RLS.
 */
export async function requireRoomFor(
  tx: Tx,
  scope: { lockKey: string; where: { uploadedByParentLinkId: string } | { campId: string } },
  limit: { count: number; bytes: number },
  byteSize: number,
): Promise<void> {
  await tx.$executeRaw`select pg_advisory_xact_lock(hashtext('documents'), hashtext(${scope.lockKey}))`;
  const used = await tx.childDocument.aggregate({
    where: { ...scope.where, deletedAt: null, status: { not: 'rejected' } },
    _count: { _all: true },
    _sum: { byteSize: true },
  });
  if (used._count._all >= limit.count || (used._sum.byteSize ?? 0) + byteSize > limit.bytes) {
    throw new ApiError(409, 'too_many_documents', 'No room for another document');
  }
}
