import { ApiErrorBody, MemberListResponse } from '@zdravka/contracts';
import { describe, expect, it } from 'vitest';
import { api, campWithTeam, createCamp, newStaff } from '../test/api.ts';
import {
  childInput,
  childUpsert,
  diaryAppend,
  doseInput,
  doseRecord,
  injuryInput,
  newId,
  planInput,
  planUpsert,
  pull,
  push,
} from '../test/sync.ts';

describe('POST /api/v1/sync/push (M2.3)', () => {
  it('applies a child, its plan and doses from one push, parents first', async () => {
    const { camp, medic } = await campWithTeam();
    const child = childInput(camp.id);
    const plan = planInput(camp.id, child.id);
    const doses = Array.from({ length: 50 }, () => doseRecord(doseInput(plan)));
    const results = await push(medic, camp.id, [childUpsert(child), planUpsert(plan), ...doses]);

    expect(results.map((r) => r.status)).toEqual(Array(52).fill('applied'));
    expect(results.slice(0, 2)).toMatchObject([{ version: 1 }, { version: 1 }]);
  });

  it('answers a retried push with the stored results (committed, answer lost)', async () => {
    const { camp, medic } = await campWithTeam();
    const mutations = [childUpsert(childInput(camp.id))];
    const deviceId = newId();
    const first = await push(medic, camp.id, mutations, deviceId);
    const second = await push(medic, camp.id, mutations, deviceId);
    expect(second).toEqual(first);
    const changes = (await pull(medic, camp.id)).changes.filter((c) => c.entity === 'child');
    expect(changes).toHaveLength(1);
  });

  it('reports a stale edit as a conflict with the server row', async () => {
    const { camp, medic } = await campWithTeam();
    const child = childInput(camp.id);
    await push(medic, camp.id, [childUpsert(child)]);
    await push(medic, camp.id, [childUpsert({ ...child, notes: 'první úprava' }, 1)]);
    const [result] = await push(medic, camp.id, [childUpsert({ ...child, notes: 'souběžná úprava' }, 1)]);
    expect(result).toMatchObject({
      status: 'conflict',
      current: { entity: 'child', data: { notes: 'první úprava', version: 2 } },
    });
  });

  it('accepts consecutive offline edits with predicted versions in one push', async () => {
    const { camp, medic } = await campWithTeam();
    const child = childInput(camp.id);
    const results = await push(medic, camp.id, [
      childUpsert(child),
      childUpsert({ ...child, notes: 'a' }, 1),
      childUpsert({ ...child, notes: 'b' }, 2),
    ]);
    expect(results.map((r) => (r.status === 'applied' ? r.version : r.status))).toEqual([1, 2, 3]);
  });

  it('lets leaders record doses and diary entries but not edit children (forbidden)', async () => {
    const { camp, medic, leader } = await campWithTeam();
    const child = childInput(camp.id);
    const plan = planInput(camp.id, child.id);
    await push(medic, camp.id, [childUpsert(child), planUpsert(plan)]);

    const results = await push(leader, camp.id, [
      doseRecord(doseInput(plan)),
      diaryAppend(injuryInput(camp.id, child.id)),
      childUpsert({ ...child, notes: 'vedoucí' }, 1),
      planUpsert(planInput(camp.id, child.id)),
    ]);
    expect(results.map((r) => (r.status === 'rejected' ? r.code : r.status))).toEqual([
      'applied',
      'applied',
      'forbidden',
      'forbidden',
    ]);
  });

  it('sets who recorded a dose from the session, not from the payload', async () => {
    const { camp, medic, leader } = await campWithTeam();
    const child = childInput(camp.id);
    const plan = planInput(camp.id, child.id);
    await push(medic, camp.id, [childUpsert(child), planUpsert(plan)]);
    const deviceId = newId();
    await push(leader, camp.id, [doseRecord(doseInput(plan))], deviceId);

    const dose = (await pull(medic, camp.id)).changes.find((c) => c.entity === 'dose_event');
    expect(dose).toMatchObject({ op: 'upsert', data: { recordedById: leader.userId, deviceId } });
  });

  it('rejects references to rows that do not exist in this camp', async () => {
    const { camp, medic } = await campWithTeam();
    const other = await campWithTeam();
    const foreignChild = childInput(other.camp.id);
    const foreignPlan = planInput(other.camp.id, foreignChild.id);
    await push(other.medic, other.camp.id, [childUpsert(foreignChild), planUpsert(foreignPlan)]);

    const results = await push(medic, camp.id, [
      planUpsert(planInput(camp.id, foreignChild.id)),
      doseRecord(doseInput({ ...foreignPlan, campId: camp.id })),
      diaryAppend(injuryInput(camp.id, foreignChild.id)),
    ]);
    expect(results.map((r) => (r.status === 'rejected' ? r.code : r.status))).toEqual([
      'not_found',
      'not_found',
      'not_found',
    ]);
  });

  it('refuses an id that another camp already uses (id_taken) and a payload for another camp', async () => {
    const a = await campWithTeam();
    const b = await campWithTeam();
    const child = childInput(a.camp.id);
    await push(a.medic, a.camp.id, [childUpsert(child)]);

    const [taken, wrongCamp] = await push(b.medic, b.camp.id, [
      childUpsert({ ...child, campId: b.camp.id }),
      childUpsert(childInput(a.camp.id)),
    ]);
    expect(taken).toMatchObject({ status: 'rejected', code: 'id_taken' });
    expect(wrongCamp).toMatchObject({ status: 'rejected', code: 'invalid' });
  });

  it('rejects a device clock more than 10 minutes ahead', async () => {
    const { camp, medic } = await campWithTeam();
    const child = childInput(camp.id);
    const future = new Date(Date.now() + 11 * 60_000).toISOString();
    const [, result] = await push(medic, camp.id, [
      childUpsert(child),
      diaryAppend(injuryInput(camp.id, child.id, { recordedAt: future })),
    ]);
    expect(result).toMatchObject({ status: 'rejected', code: 'invalid' });
  });

  it('accepts a correction of an entry made in the same push', async () => {
    const { camp, medic } = await campWithTeam();
    const child = childInput(camp.id);
    const original = injuryInput(camp.id, child.id);
    const correction = injuryInput(camp.id, child.id, { supersedesId: original.id, summary: 'Odřený loket' });
    const results = await push(medic, camp.id, [
      childUpsert(child),
      diaryAppend(original),
      diaryAppend(correction),
    ]);
    expect(results.map((r) => r.status)).toEqual(['applied', 'applied', 'applied']);
  });

  it('is closed to non-members (403) and validates the body (400)', async () => {
    const { camp } = await campWithTeam();
    const stranger = await newStaff();
    const res = await api(stranger, 'POST', '/sync/push', {
      campId: camp.id,
      deviceId: newId(),
      mutations: [childUpsert(childInput(camp.id))],
    });
    expect(res.status).toBe(403);
    const own = await newStaff();
    const ownCamp = await createCamp(own);
    const bad = await api(own, 'POST', '/sync/push', {
      campId: ownCamp.id,
      deviceId: newId(),
      mutations: [],
    });
    expect(bad.status).toBe(400);
  });
});

describe('GET /api/v1/sync/pull (M2.2)', () => {
  it('returns changes in commit order with keyset paging', async () => {
    const { camp, medic } = await campWithTeam();
    const children = Array.from({ length: 5 }, () => childInput(camp.id));
    await push(
      medic,
      camp.id,
      children.map((c) => childUpsert(c)),
    );

    const all = await pull(medic, camp.id);
    const seqs = all.changes.map((c) => c.seq);
    expect(seqs).toEqual([...seqs].sort((x, y) => x - y));
    expect(all.changes.filter((c) => c.entity === 'child').map((c) => c.rowId)).toEqual(
      children.map((c) => c.id),
    );

    const res = await api(medic, 'GET', `/sync/pull?campId=${camp.id}&cursor=0&epoch=0&limit=2`);
    const firstPage = await res.json<{ changes: unknown[]; hasMore: boolean; nextCursor: number }>();
    expect(firstPage.changes).toHaveLength(2);
    expect(firstPage.hasMore).toBe(true);
    const rest = await pull(medic, camp.id, firstPage.nextCursor);
    expect(rest.changes.length).toBe(all.changes.length - 2);
  });

  it('never sends server-only columns', async () => {
    const { camp, medic } = await campWithTeam({ demo: true });
    const changes = (await pull(medic, camp.id)).changes;
    const campChange = changes.find((c) => c.entity === 'camp');
    expect(campChange && 'data' in campChange ? Object.keys(campChange.data) : []).not.toContain(
      'demoExpiresAt',
    );
  });

  it('asks a device to start over after a role change (409 resync)', async () => {
    const { camp, medic, leader } = await campWithTeam();
    const first = await pull(leader, camp.id);
    const members = MemberListResponse.parse(
      await (await api(medic, 'GET', `/camps/${camp.id}/members`)).json(),
    );
    const leaderRow = members.members.find((m) => m.userId === leader.userId);
    if (!leaderRow) throw new Error('leader not found');
    await api(medic, 'PATCH', `/camps/${camp.id}/members/${leaderRow.id}`, { role: 'medic' });

    const res = await api(
      leader,
      'GET',
      `/sync/pull?campId=${camp.id}&cursor=${first.nextCursor}&epoch=${first.epoch}`,
    );
    expect(res.status).toBe(409);
    expect(ApiErrorBody.parse(await res.json()).error.code).toBe('resync');
    const again = await pull(leader, camp.id, 0, 0);
    expect(again.role).toBe('medic');
    expect(again.epoch).toBe(first.epoch + 1);
  });

  it('answers 403 to a revoked member, so the device wipes the camp', async () => {
    const { camp, medic, leader } = await campWithTeam();
    const members = MemberListResponse.parse(
      await (await api(medic, 'GET', `/camps/${camp.id}/members`)).json(),
    );
    const leaderRow = members.members.find((m) => m.userId === leader.userId);
    if (!leaderRow) throw new Error('leader not found');
    await api(medic, 'PATCH', `/camps/${camp.id}/members/${leaderRow.id}`, { revoked: true });
    const res = await api(leader, 'GET', `/sync/pull?campId=${camp.id}&cursor=0&epoch=0`);
    expect(res.status).toBe(403);
  });
});
