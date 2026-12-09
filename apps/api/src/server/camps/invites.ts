import type { CreateInviteRequest, InviteDto, RedeemInviteResponse } from '@zdravka/contracts';
import { ApiError } from '../../http/errors.ts';
import { authorize } from '../auth/policies.ts';
import type { AuthContext } from '../auth/session.ts';
import type { Tx } from '../db/request-context.ts';
import { newCapabilityToken, sha256 } from '../security/tokens.ts';
import { getCamp } from './camps.ts';

export const INVITE_TTL_MS = 24 * 60 * 60 * 1000;

/**
 * US-02: a medic creates a one-use invite valid for 24 hours. The token is
 * returned once, for the QR code; only its SHA-256 is stored.
 */
export async function createInvite(
  tx: Tx,
  ctx: AuthContext,
  campId: string,
  input: CreateInviteRequest,
  now = new Date(),
): Promise<InviteDto> {
  await authorize(tx, ctx, campId, 'invites.manage');
  const token = newCapabilityToken();
  const invite = await tx.campInvite.create({
    data: {
      campId,
      role: input.role,
      tokenHash: await sha256(token),
      createdById: ctx.userId,
      expiresAt: new Date(now.getTime() + INVITE_TTL_MS),
    },
    select: { id: true, role: true, expiresAt: true },
  });
  await tx.auditEvent.create({
    data: { campId, action: 'member_invited', actorUserId: ctx.userId, targetId: invite.id },
    select: { id: true },
  });
  return { id: invite.id, token, role: invite.role, expiresAt: invite.expiresAt.toISOString() };
}

/** *Zrušit pozvánku*: the QR stops working at once. */
export async function revokeInvite(
  tx: Tx,
  ctx: AuthContext,
  campId: string,
  inviteId: string,
): Promise<void> {
  await authorize(tx, ctx, campId, 'invites.manage');
  const { count } = await tx.campInvite.updateMany({
    where: { id: inviteId, campId, revokedAt: null },
    data: { revokedAt: new Date() },
  });
  if (count === 0) throw new ApiError(404, 'not_found', 'Invite not found');
}

type RedeemOutcome = {
  outcome: 'joined' | 'already_member' | 'invalid' | 'not_demo';
  camp_id: string | null;
};

/**
 * Joins the camp of a scanned invite (`app.redeem_invite`, SECURITY DEFINER:
 * the caller cannot see the camp before joining). Every unusable invite gets
 * the same answer. `demoOnly` is the Expo Go guard (ADR-0012 § 1a).
 */
export async function redeemInvite(
  tx: Tx,
  ctx: AuthContext,
  token: string,
  demoOnly: boolean,
): Promise<RedeemInviteResponse> {
  const [result] = await tx.$queryRaw<RedeemOutcome[]>`
    select outcome, camp_id::text as camp_id from app.redeem_invite(${await sha256(token)}, ${demoOnly})`;
  if (!result || result.outcome === 'invalid' || result.camp_id === null) {
    if (result?.outcome === 'not_demo') {
      throw new ApiError(409, 'not_demo_camp', 'Expo Go can join demo camps only');
    }
    throw new ApiError(404, 'invalid_invite', 'This invite cannot be used');
  }
  return { camp: await getCamp(tx, ctx, result.camp_id) };
}
