import { ApiErrorBody, CampDto, CampListResponse, MemberListResponse } from '@zdravka/contracts';
import { SELF } from 'cloudflare:test';
import { describe, expect, it } from 'vitest';
import { BASE } from '../test/auth.ts';
import {
  api,
  campInput,
  campWithTeam,
  createCamp,
  invite,
  newStaff,
  nextIp,
  sameNetwork,
} from '../test/api.ts';
import { claimForNetwork } from '../test/quota.ts';

async function errorCode(res: Response) {
  return ApiErrorBody.parse(await res.json()).error.code;
}

describe('POST /api/v1/camps (US-01)', () => {
  it('creates a camp whose creator is its medic', async () => {
    const medic = await newStaff();
    const camp = await createCamp(medic, { name: 'Bobří řeka 2026' });
    expect(camp).toMatchObject({
      name: 'Bobří řeka 2026',
      role: 'medic',
      isDemo: false,
      demoExpiresAt: null,
    });

    const list = CampListResponse.parse(await (await api(medic, 'GET', '/camps')).json());
    expect(list.camps.map((c) => c.id)).toEqual([camp.id]);
  });

  it('is idempotent for the same device id and refuses an id taken by another camp', async () => {
    const medic = await newStaff();
    const input = campInput();
    expect((await api(medic, 'POST', '/camps', input)).status).toBe(201);
    expect((await api(medic, 'POST', '/camps', input)).status).toBe(201);

    const other = await newStaff();
    const res = await api(other, 'POST', '/camps', input);
    expect(res.status).toBe(409);
    expect(await errorCode(res)).toBe('conflict');
  });

  it('creates a 7-day demo camp for Expo Go', async () => {
    const medic = await newStaff();
    const camp = await createCamp(medic, { demo: true });
    expect(camp.isDemo).toBe(true);
    expect(Date.parse(camp.demoExpiresAt ?? '') - Date.now()).toBeGreaterThan(6.9 * 86_400_000);
  });

  it.each([
    ['ends before it starts', { startsOn: '2026-07-20', endsOn: '2026-07-10' }],
    ['lasts longer than 60 days', { startsOn: '2026-06-01', endsOn: '2026-08-15' }],
    ['has a one-letter name', { name: 'B' }],
    ['has an invalid time zone', { timezone: 'Prague' }],
  ])('rejects a camp that %s', async (_, overrides) => {
    const medic = await newStaff();
    const res = await api(medic, 'POST', '/camps', campInput(overrides));
    expect(res.status).toBe(400);
  });

  it('refuses an unknown time zone and a start outside a year back / two years ahead (L-6)', async () => {
    const medic = await newStaff();
    for (const overrides of [
      { timezone: 'Foo/Bar' },
      { startsOn: '9999-07-11', endsOn: '9999-07-25' },
      { startsOn: '2020-07-11', endsOn: '2020-07-25' },
    ]) {
      const res = await api(medic, 'POST', '/camps', campInput(overrides));
      expect(res.status, JSON.stringify(overrides)).toBe(400);
    }
  });

  it('lets one user create at most 10 camps a day, from any network (M-2)', async () => {
    const medic = await newStaff();
    for (let i = 0; i < 10; i += 1) await createCamp({ ...medic, ip: nextIp() });
    const res = await api({ ...medic, ip: nextIp() }, 'POST', '/camps', campInput());
    expect(res.status).toBe(429);
    expect(await errorCode(res)).toBe('quota_exceeded');
    // Another user is not affected.
    await createCamp(await newStaff());
  });

  it('lets one network create at most 10 camps a day, whatever its accounts (N-2)', async () => {
    const medic = await newStaff();
    await claimForNetwork(sameNetwork(medic.ip), 'camp', 10);
    const res = await api(medic, 'POST', '/camps', campInput());
    expect(res.status).toBe(429);
    expect(await errorCode(res)).toBe('quota_exceeded');
    // The same user from another network is not affected.
    await createCamp({ ...medic, ip: nextIp() });
  });

  it('requires a session', async () => {
    const res = await api(null, 'POST', '/camps', campInput());
    expect(res.status).toBe(401);
    expect(await errorCode(res)).toBe('unauthorized');
  });

  it('requires JSON', async () => {
    const medic = await newStaff();
    const res = await api(medic, 'POST', '/camps', undefined, { 'content-type': 'text/plain' });
    expect(res.status).toBe(415);
  });

  it('rejects a cross-origin browser request', async () => {
    const medic = await newStaff();
    const res = await api(medic, 'POST', '/camps', campInput(), { origin: 'https://evil.example' });
    expect(res.status).toBe(403);
  });
});

describe('invites (US-02)', () => {
  it('lets a leader join with a one-use invite', async () => {
    const { camp, medic, leader } = await campWithTeam();
    const members = MemberListResponse.parse(
      await (await api(medic, 'GET', `/camps/${camp.id}/members`)).json(),
    );
    expect(members.members.map((m) => m.role).sort()).toEqual(['leader', 'medic']);
    expect(members.members.find((m) => m.userId === medic.userId)?.isMe).toBe(true);

    const leaderView = CampDto.parse(await (await api(leader, 'GET', `/camps/${camp.id}`)).json());
    expect(leaderView.role).toBe('leader');
  });

  it('refuses a used, revoked, unknown or expired invite with the same answer', async () => {
    const medic = await newStaff();
    const camp = await createCamp(medic);
    const used = await invite(medic, camp.id, 'leader');
    expect((await api(await newStaff(), 'POST', '/invites/redeem', { token: used.token })).status).toBe(200);

    const revoked = await invite(medic, camp.id, 'leader');
    expect((await api(medic, 'POST', `/camps/${camp.id}/invites/${revoked.id}/revoke`, {})).status).toBe(204);

    for (const token of [used.token, revoked.token, 'A'.repeat(43)]) {
      const res = await api(await newStaff(), 'POST', '/invites/redeem', { token });
      expect(res.status).toBe(404);
      expect(await errorCode(res)).toBe('invalid_invite');
    }
  });

  it('keeps an active member in their role when they scan another invite', async () => {
    const { camp, medic } = await campWithTeam();
    const extra = await invite(medic, camp.id, 'leader');
    const res = await api(medic, 'POST', '/invites/redeem', { token: extra.token });
    expect(await res.json<unknown>()).toMatchObject({ camp: { role: 'medic' } });
  });

  it('lets Expo Go join demo camps only', async () => {
    const medic = await newStaff();
    const real = await createCamp(medic);
    const demo = await createCamp(medic, { demo: true });

    const refused = await api(await newStaff(), 'POST', '/invites/redeem', {
      token: (await invite(medic, real.id, 'leader')).token,
      demoOnly: true,
    });
    expect(refused.status).toBe(409);
    expect(await errorCode(refused)).toBe('not_demo_camp');

    const joined = await api(await newStaff(), 'POST', '/invites/redeem', {
      token: (await invite(medic, demo.id, 'leader')).token,
      demoOnly: true,
    });
    expect(joined.status).toBe(200);
  });

  it('lets only medics invite', async () => {
    const { camp, leader } = await campWithTeam();
    const res = await api(leader, 'POST', `/camps/${camp.id}/invites`, { role: 'leader' });
    expect(res.status).toBe(403);
  });

  it('limits redemption attempts per user (RL_INVITE)', async () => {
    const caller = await newStaff();
    const statuses: number[] = [];
    for (let i = 0; i < 11; i++) {
      statuses.push((await api(caller, 'POST', '/invites/redeem', { token: 'B'.repeat(43) })).status);
    }
    expect(statuses.slice(0, 10).every((s) => s === 404)).toBe(true);
    expect(statuses[10]).toBe(429);
  });
});

describe('members', () => {
  it('lets a medic promote a leader and blocks removing the last medic', async () => {
    const { camp, medic, leader } = await campWithTeam();
    const members = MemberListResponse.parse(
      await (await api(medic, 'GET', `/camps/${camp.id}/members`)).json(),
    );
    const me = members.members.find((m) => m.isMe);
    const other = members.members.find((m) => !m.isMe);
    if (!me || !other) throw new Error('team not found');

    const demoteSelf = await api(medic, 'PATCH', `/camps/${camp.id}/members/${me.id}`, { role: 'leader' });
    expect(demoteSelf.status).toBe(409);
    expect(await errorCode(demoteSelf)).toBe('last_medic');

    const promote = await api(medic, 'PATCH', `/camps/${camp.id}/members/${other.id}`, { role: 'medic' });
    expect(promote.status).toBe(200);
    expect(CampDto.parse(await (await api(leader, 'GET', `/camps/${camp.id}`)).json()).role).toBe('medic');

    expect((await api(medic, 'PATCH', `/camps/${camp.id}/members/${me.id}`, { role: 'leader' })).status).toBe(
      200,
    );
  });

  it('gives a revoked member 403 on the next request (T-19)', async () => {
    const { camp, medic, leader } = await campWithTeam();
    const members = MemberListResponse.parse(
      await (await api(medic, 'GET', `/camps/${camp.id}/members`)).json(),
    );
    const target = members.members.find((m) => m.userId === leader.userId);
    if (!target) throw new Error('leader not found');

    expect(
      (await api(medic, 'PATCH', `/camps/${camp.id}/members/${target.id}`, { revoked: true })).status,
    ).toBe(204);
    const res = await api(leader, 'GET', `/camps/${camp.id}`);
    expect(res.status).toBe(403);
    expect(CampListResponse.parse(await (await api(leader, 'GET', '/camps')).json()).camps).toEqual([]);
  });

  it('keeps leaders from managing the team', async () => {
    const { camp, medic, leader } = await campWithTeam();
    const members = MemberListResponse.parse(
      await (await api(medic, 'GET', `/camps/${camp.id}/members`)).json(),
    );
    const medicRow = members.members.find((m) => m.userId === medic.userId);
    if (!medicRow) throw new Error('medic not found');
    const res = await api(leader, 'PATCH', `/camps/${camp.id}/members/${medicRow.id}`, { revoked: true });
    expect(res.status).toBe(403);
  });
});

describe('PUT /api/v1/me/profile', () => {
  it('renames the profile and the membership snapshot', async () => {
    const { camp, medic, leader } = await campWithTeam();
    const res = await api(leader, 'PUT', '/me/profile', { displayName: 'Ondra' });
    expect(res.status).toBe(200);
    const members = MemberListResponse.parse(
      await (await api(medic, 'GET', `/camps/${camp.id}/members`)).json(),
    );
    expect(members.members.find((m) => m.userId === leader.userId)?.displayName).toBe('Ondra');
  });

  it('rejects an empty or control-character name', async () => {
    const who = await newStaff();
    expect((await api(who, 'PUT', '/me/profile', { displayName: '   ' })).status).toBe(400);
    expect((await api(who, 'PUT', '/me/profile', { displayName: 'a\u0007b' })).status).toBe(400);
  });
});

describe('POST /api/auth/delete-user (US-22)', () => {
  async function deleteAccount(token: string) {
    return SELF.fetch(`${BASE}/api/auth/delete-user`, {
      method: 'POST',
      headers: { authorization: `Bearer ${token}`, 'content-type': 'application/json' },
      body: '{}',
    });
  }

  it('refuses the last medic of an open camp', async () => {
    const medic = await newStaff();
    await createCamp(medic);
    const res = await deleteAccount(medic.token);
    expect(res.status).toBe(409);
    expect((await res.json<{ code?: string }>()).code).toBe('LAST_MEDIC');
  });

  it('deletes a leader and their sessions; the camp keeps its records', async () => {
    const { camp, medic, leader } = await campWithTeam();
    expect((await deleteAccount(leader.token)).status).toBe(200);
    expect((await api(leader, 'GET', '/camps')).status).toBe(401);
    const members = MemberListResponse.parse(
      await (await api(medic, 'GET', `/camps/${camp.id}/members`)).json(),
    );
    expect(members.members).toHaveLength(1);
  });

  it('lets a medic go once another medic holds the camp', async () => {
    const { camp, medic, leader } = await campWithTeam();
    const members = MemberListResponse.parse(
      await (await api(medic, 'GET', `/camps/${camp.id}/members`)).json(),
    );
    const leaderRow = members.members.find((m) => m.userId === leader.userId);
    if (!leaderRow) throw new Error('leader not found');
    await api(medic, 'PATCH', `/camps/${camp.id}/members/${leaderRow.id}`, { role: 'medic' });
    expect((await deleteAccount(medic.token)).status).toBe(200);
  });

  it('closes the anonymous plugin deletion endpoint, which has no guard', async () => {
    const medic = await newStaff();
    await createCamp(medic);
    const res = await SELF.fetch(`${BASE}/api/auth/delete-anonymous-user`, {
      method: 'POST',
      headers: { authorization: `Bearer ${medic.token}`, 'content-type': 'application/json' },
      body: '{}',
    });
    expect(res.status).toBeGreaterThanOrEqual(400);
    expect((await api(medic, 'GET', '/camps')).status).toBe(200);
  });
});
