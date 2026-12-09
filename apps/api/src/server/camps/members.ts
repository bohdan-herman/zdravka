import type { MemberDto, UpdateMemberRequest } from '@zdravka/contracts';
import { ApiError } from '../../http/errors.ts';
import { authorize } from '../auth/policies.ts';
import type { AuthContext } from '../auth/session.ts';
import type { Tx } from '../db/request-context.ts';

const MEMBER_SELECT = { id: true, userId: true, displayName: true, role: true, joinedAt: true } as const;

type MemberRow = {
  id: string;
  userId: string;
  displayName: string;
  role: 'medic' | 'leader';
  joinedAt: Date;
};

function toMemberDto(member: MemberRow, ctx: AuthContext): MemberDto {
  return {
    id: member.id,
    userId: member.userId,
    displayName: member.displayName,
    role: member.role,
    joinedAt: member.joinedAt.toISOString(),
    isMe: member.userId === ctx.userId,
  };
}

/** *Tábor → Tým*: active members, medics first. */
export async function listMembers(tx: Tx, ctx: AuthContext, campId: string): Promise<MemberDto[]> {
  await authorize(tx, ctx, campId, 'members.list');
  const members = await tx.campMember.findMany({
    where: { campId, revokedAt: null },
    select: MEMBER_SELECT,
    orderBy: [{ role: 'asc' }, { displayName: 'asc' }, { joinedAt: 'asc' }],
  });
  return members.map((m) => toMemberDto(m, ctx));
}

/**
 * A medic changes a member's role or revokes them (US-02). The camp must keep
 * at least one active medic: the medics' rows are locked first, so two medics
 * demoting each other at the same time cannot both succeed. A role change or
 * a revocation bumps `sync_epoch`, so the device resynchronises (ADR-0008);
 * a revoked device gets 403 on its next request and wipes the camp (T-19).
 */
export async function updateMember(
  tx: Tx,
  ctx: AuthContext,
  campId: string,
  memberId: string,
  patch: UpdateMemberRequest,
): Promise<MemberDto | null> {
  await authorize(tx, ctx, campId, 'members.manage');
  const medics = await tx.$queryRaw<{ id: string }[]>`
    select id::text as id from public.camp_members
    where camp_id = ${campId}::uuid and role = 'medic' and revoked_at is null
    for update`;
  const target = await tx.campMember.findFirst({
    where: { id: memberId, campId, revokedAt: null },
    select: MEMBER_SELECT,
  });
  if (!target) throw new ApiError(404, 'not_found', 'Member not found');

  const losesMedic = target.role === 'medic' && ('revoked' in patch || patch.role === 'leader');
  if (losesMedic && medics.length <= 1) {
    throw new ApiError(409, 'last_medic', 'The camp needs at least one medic');
  }

  if ('revoked' in patch) {
    // Audit first: a medic who revokes themselves is no longer a member for
    // the statements after the update, and RLS would refuse the audit row.
    await audit(tx, ctx, campId, 'member_revoked', target.id);
    await tx.campMember.update({
      where: { id: target.id },
      data: { revokedAt: new Date(), syncEpoch: { increment: 1 } },
      select: { id: true },
    });
    return null;
  }

  if (patch.role === target.role) return toMemberDto(target, ctx);
  const updated = await tx.campMember.update({
    where: { id: target.id },
    data: { role: patch.role, syncEpoch: { increment: 1 } },
    select: MEMBER_SELECT,
  });
  await audit(tx, ctx, campId, 'member_role_changed', target.id);
  return toMemberDto(updated, ctx);
}

async function audit(
  tx: Tx,
  ctx: AuthContext,
  campId: string,
  action: 'member_revoked' | 'member_role_changed',
  targetId: string,
): Promise<void> {
  await tx.auditEvent.create({
    data: { campId, action, actorUserId: ctx.userId, targetId },
    select: { id: true },
  });
}
