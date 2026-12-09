import type { CreateParentLinkRequest, ParentLinkDto } from '@zdravka/contracts';
import { purgeAfter } from '@zdravka/domain';
import { ApiError } from '../../http/errors.ts';
import { authorize } from '../auth/policies.ts';
import type { AuthContext } from '../auth/session.ts';
import type { Tx } from '../db/request-context.ts';
import { newCapabilityToken, sha256 } from '../security/tokens.ts';

/** The link lives as long as the camp's data (retention, Act 258/2000 Sb.). */
function linkExpiry(endsOn: string): Date {
  return new Date(`${purgeAfter(endsOn)}T00:00:00Z`);
}

/** The URL the medic shares; the token rides in the fragment, never in a request line (T-21). */
export function parentLinkUrl(baseUrl: string, token: string): string {
  return `${new URL('/f', baseUrl).toString()}#t=${token}`;
}

/**
 * M5.1 (US-13): a new link for a child; the child's previous link stops
 * working at once. The token is returned once; only its SHA-256 is stored.
 */
export async function createParentLink(
  tx: Tx,
  ctx: AuthContext,
  campId: string,
  input: CreateParentLinkRequest,
  baseUrl: string,
  now = new Date(),
): Promise<ParentLinkDto> {
  await authorize(tx, ctx, campId, 'parentLinks.manage');
  const child = await tx.child.findFirst({
    where: { id: input.childId, campId },
    select: { id: true, camp: { select: { endsOn: true } } },
  });
  if (!child) throw new ApiError(404, 'not_found', 'Child not found');
  await tx.parentLink.updateMany({
    where: { campId, childId: child.id, revokedAt: null },
    data: { revokedAt: now },
  });
  const token = newCapabilityToken();
  const link = await tx.parentLink.create({
    data: {
      campId,
      childId: child.id,
      tokenHash: await sha256(token),
      createdById: ctx.userId,
      expiresAt: linkExpiry(child.camp.endsOn.toISOString().slice(0, 10)),
    },
    select: { id: true, expiresAt: true },
  });
  await tx.auditEvent.create({
    data: { campId, action: 'parent_link_created', actorUserId: ctx.userId, targetId: link.id },
    select: { id: true },
  });
  return { id: link.id, url: parentLinkUrl(baseUrl, token), expiresAt: link.expiresAt.toISOString() };
}

/** *Zrušit odkaz* (US-13): the parent form stops working at once. */
export async function revokeParentLink(
  tx: Tx,
  ctx: AuthContext,
  campId: string,
  linkId: string,
): Promise<void> {
  await authorize(tx, ctx, campId, 'parentLinks.manage');
  const { count } = await tx.parentLink.updateMany({
    where: { id: linkId, campId, revokedAt: null },
    data: { revokedAt: new Date() },
  });
  if (count === 0) throw new ApiError(404, 'not_found', 'Link not found');
  await tx.auditEvent.create({
    data: { campId, action: 'parent_link_revoked', actorUserId: ctx.userId, targetId: linkId },
    select: { id: true },
  });
}
