import type { MemberDto } from '@zdravka/contracts';
import { ApiRequestError } from '../../api/client';
import { describeError } from '../../ui/errors';

export const ROLE_LABEL = { medic: 'Zdravotník', leader: 'Vedoucí' } as const;

export type MemberAction =
  { kind: 'role'; role: MemberDto['role']; label: string } | { kind: 'revoke'; label: string };

/** What a medic may do with a member row; leaders only read the list. */
export function memberActions(member: MemberDto, viewerIsMedic: boolean): MemberAction[] {
  if (!viewerIsMedic) return [];
  const actions: MemberAction[] = [
    member.role === 'medic'
      ? { kind: 'role', role: 'leader', label: 'Změnit na vedoucího' }
      : { kind: 'role', role: 'medic', label: 'Změnit na zdravotníka' },
  ];
  if (!member.isMe) actions.push({ kind: 'revoke', label: 'Odebrat z tábora' });
  return actions;
}

export function memberErrorText(error: unknown): string {
  if (error instanceof ApiRequestError && error.code === 'last_medic') {
    return 'Tábor musí mít aspoň jednoho zdravotníka. Nejdřív udělejte zdravotníkem někoho jiného.';
  }
  return describeError(error);
}
