import { describe, expect, it } from '@jest/globals';
import type { MemberDto } from '@zdravka/contracts';
import { ApiRequestError } from '../../api/client';
import { memberActions, memberErrorText } from './member-actions';

const member = (patch: Partial<MemberDto>): MemberDto => ({
  id: '0193f0a0-0000-7000-8000-000000000001',
  userId: '0193f0a0-0000-7000-8000-000000000002',
  displayName: 'Ondra',
  role: 'leader',
  joinedAt: '2026-07-11T08:00:00.000Z',
  isMe: false,
  ...patch,
});

describe('memberActions', () => {
  it('lets a medic promote or remove another member', () => {
    expect(memberActions(member({}), true).map((a) => a.label)).toEqual([
      'Změnit na zdravotníka',
      'Odebrat z tábora',
    ]);
  });

  it('never offers removing yourself, only handing over the role', () => {
    expect(memberActions(member({ role: 'medic', isMe: true }), true).map((a) => a.label)).toEqual([
      'Změnit na vedoucího',
    ]);
  });

  it('gives leaders a read-only list', () => {
    expect(memberActions(member({}), false)).toEqual([]);
  });
});

describe('memberErrorText', () => {
  it('explains the last-medic rule', () => {
    expect(memberErrorText(new ApiRequestError(409, 'last_medic'))).toMatch(/aspoň jednoho zdravotníka/);
  });
});
