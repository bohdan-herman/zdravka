import type { MemberRole } from '@zdravka/contracts';
import { ApiError } from '../../http/errors.ts';
import type { Tx } from '../db/request-context.ts';
import type { AuthContext } from './session.ts';

/**
 * Application-layer authorisation, the primary guard (ADR-0004). Deny by
 * default: an action that is not listed here is allowed to nobody, and a
 * caller without an active membership of the camp may do nothing in it.
 * Postgres RLS enforces the same rules again as the second line.
 * The matrix is docs/02-architecture.md § 6 ("Who can do what").
 */
export const CAMP_ACTIONS = {
  'camp.read': ['medic', 'leader'],
  'camp.update': ['medic'],
  'members.list': ['medic', 'leader'],
  'members.manage': ['medic'],
  'invites.manage': ['medic'],
  'sync.pull': ['medic', 'leader'],
  'sync.push': ['medic', 'leader'],
  'dose.record': ['medic', 'leader'],
  'diary.append': ['medic', 'leader'],
  'children.write': ['medic'],
  'plans.write': ['medic'],
  'submissions.review': ['medic'],
  'documents.read': ['medic'],
  'documents.write': ['medic'],
  'parentLinks.manage': ['medic'],
  'reports.publish': ['medic'],
  'audit.read': ['medic'],
} as const satisfies Record<string, readonly MemberRole[]>;

export type CampAction = keyof typeof CAMP_ACTIONS;

export function can(role: MemberRole | null, action: CampAction): boolean {
  if (role === null) return false;
  const allowed: readonly MemberRole[] = CAMP_ACTIONS[action] ?? [];
  return allowed.includes(role);
}

export type Membership = {
  id: string;
  campId: string;
  role: MemberRole;
  /** Snapshot stored on the records this member writes. */
  displayName: string;
  /** Bumped on role change; devices with an older epoch resync (ADR-0008). */
  syncEpoch: number;
};

/** The caller's active membership of the camp, or null (revoked, never joined, unknown camp). */
export async function findMembership(tx: Tx, ctx: AuthContext, campId: string): Promise<Membership | null> {
  const member = await tx.campMember.findUnique({
    where: { campId_userId: { campId, userId: ctx.userId } },
    select: { id: true, campId: true, role: true, displayName: true, syncEpoch: true, revokedAt: true },
  });
  if (!member || member.revokedAt !== null) return null;
  return {
    id: member.id,
    campId: member.campId,
    role: member.role,
    displayName: member.displayName,
    syncEpoch: member.syncEpoch,
  };
}

/**
 * Throws 403 unless the caller may perform `action` in the camp. Unknown
 * camps, other camps and revoked memberships all get the same 403, so the
 * answer reveals nothing, and a revoked device knows to wipe the camp (T-19).
 */
export async function authorize(
  tx: Tx,
  ctx: AuthContext,
  campId: string,
  action: CampAction,
): Promise<Membership> {
  const membership = await findMembership(tx, ctx, campId);
  if (!membership || !can(membership.role, action)) {
    throw new ApiError(403, 'forbidden', 'Not allowed in this camp');
  }
  return membership;
}
