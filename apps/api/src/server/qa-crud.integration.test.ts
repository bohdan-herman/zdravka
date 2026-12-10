import {
  CampDto,
  CampListResponse,
  MemberListResponse,
  type Change,
  type DiaryEntryInput,
  type DoseEventInput,
  type Mutation,
} from '@zdravka/contracts';
import { describe, expect, it } from 'vitest';
import { Prisma } from '../generated/prisma/client.ts';
import { api, campWithTeam } from '../test/api.ts';
import { testPrisma } from '../test/db.ts';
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
import { withRequestContext } from './db/request-context.ts';

/**
 * QA pass (docs/qa/crud-and-filters.md): create / read / update / delete —
 * or the append-only equivalent — of every synced record, per actor, through
 * the API, plus what each actor reads back from `GET /sync/pull`.
 * `it.fails` marks a confirmed bug (QA-API-n in the matrix doc).
 */

const status = (r: { status: string; code?: string }) => (r.status === 'rejected' ? r.code : r.status);

/** The latest upsert of a row in a pull, as the device would hold it. */
function latest(changes: readonly Change[], entity: Change['entity'], rowId: string) {
  const change = changes.findLast((c) => c.entity === entity && c.rowId === rowId);
  return change?.op === 'upsert' ? change.data : undefined;
}

function tickInput(
  campId: string,
  childId: string,
  overrides: Partial<DiaryEntryInput> = {},
): DiaryEntryInput {
  return {
    id: newId(),
    campId,
    childId,
    kind: 'tick',
    occurredAt: new Date().toISOString(),
    recordedAt: new Date().toISOString(),
    summary: 'Klíště',
    details: null,
    supersedesId: null,
    parentVisible: true,
    bodyPoint: { view: 'front', x: 0.62, y: 0.74, region: 'knee_l' },
    data: { removedWhole: true, removedAt: null },
    ...overrides,
  } as DiaryEntryInput;
}

function followUpInput(campId: string, childId: string, followUpOfId: string): DiaryEntryInput {
  return {
    id: newId(),
    campId,
    childId,
    kind: 'follow_up',
    occurredAt: new Date().toISOString(),
    recordedAt: new Date().toISOString(),
    summary: 'Kontrola klíštěte · den 3',
    details: null,
    supersedesId: null,
    parentVisible: true,
    followUpOfId,
    data: { check: 'day3', finding: 'ok' },
  };
}

function doseReviewInput(campId: string, childId: string, resolvesDoseEventId: string): DiaryEntryInput {
  return {
    id: newId(),
    campId,
    childId,
    kind: 'dose_review',
    occurredAt: new Date().toISOString(),
    recordedAt: new Date().toISOString(),
    summary: 'Podána jedna dávka',
    details: null,
    supersedesId: null,
    parentVisible: true,
    resolvesDoseEventId,
    data: { outcome: 'one_dose_given' },
  };
}

/** A camp with two children of the medic, each with a scheduled plan. */
async function campWithTwoChildren() {
  const team = await campWithTeam();
  const tomas = childInput(team.camp.id);
  const anna = childInput(team.camp.id, { firstName: 'Anna', lastName: 'Dvořáková', allergies: '' });
  const planT = planInput(team.camp.id, tomas.id);
  const planA = planInput(team.camp.id, anna.id, { drugName: 'Ventolin', doseText: '2 vdechy' });
  const results = await push(team.medic, team.camp.id, [
    childUpsert(tomas),
    childUpsert(anna),
    planUpsert(planT),
    planUpsert(planA),
  ]);
  expect(results.map(status)).toEqual(['applied', 'applied', 'applied', 'applied']);
  return { ...team, tomas, anna, planT, planA };
}

describe('QA: camps — create and read', () => {
  it('lists and reads the camp for its medic and leader, and pulls the camp row to both', async () => {
    const { camp, medic, leader } = await campWithTeam();
    for (const who of [medic, leader]) {
      const list = CampListResponse.parse(await (await api(who, 'GET', '/camps')).json());
      expect(list.camps.map((c) => c.id)).toEqual([camp.id]);
      const one = await api(who, 'GET', `/camps/${camp.id}`);
      expect(one.status).toBe(200);
      expect(CampDto.parse(await one.json())).toMatchObject({ id: camp.id, name: camp.name });
      const row = latest((await pull(who, camp.id)).changes, 'camp', camp.id);
      expect(row).toMatchObject({
        id: camp.id,
        name: camp.name,
        startsOn: camp.startsOn,
        endsOn: camp.endsOn,
      });
    }
    const members = MemberListResponse.parse(
      await (await api(leader, 'GET', `/camps/${camp.id}/members`)).json(),
    );
    expect(members.members.map((m) => m.role).sort()).toEqual(['leader', 'medic']);
  });
});

describe('QA: children — create / read / update / delete', () => {
  it('creates, updates and marks a departure; medic and leader both read the latest version', async () => {
    const { camp, medic, leader } = await campWithTeam();
    const child = childInput(camp.id, { firstName: 'Bára', lastName: 'Šťastná-Vondráčková', allergies: '' });
    const departedAt = '2026-08-05T08:00:00.000Z';
    const results = await push(medic, camp.id, [
      childUpsert(child),
      childUpsert({ ...child, groupName: 'Lišky', allergies: 'pyl' }, 1),
      childUpsert({ ...child, groupName: 'Lišky', allergies: 'pyl', departedAt }, 2),
    ]);
    expect(results.map((r) => (r.status === 'applied' ? r.version : r.status))).toEqual([1, 2, 3]);
    for (const who of [medic, leader]) {
      expect(latest((await pull(who, camp.id)).changes, 'child', child.id)).toMatchObject({
        lastName: 'Šťastná-Vondráčková',
        groupName: 'Lišky',
        allergies: 'pyl',
        departedAt,
        version: 3,
      });
    }
  });

  it('has no delete: the sync contract refuses a child.delete mutation (400)', async () => {
    const { camp, medic } = await campWithTeam();
    const child = childInput(camp.id);
    await push(medic, camp.id, [childUpsert(child)]);
    const res = await api(medic, 'POST', '/sync/push', {
      campId: camp.id,
      deviceId: newId(),
      mutations: [{ type: 'child.delete', mutationId: newId(), childId: child.id }],
    });
    expect(res.status).toBe(400);
  });
});

describe('QA: medication plans — create / read / update / discontinue', () => {
  it('updates and discontinues a plan, reports a stale edit, and refuses moving it to another child', async () => {
    const { camp, medic, leader, tomas, anna, planT } = await campWithTwoChildren();
    const discontinuedAt = '2026-08-03T06:00:00.000Z';
    const results = await push(medic, camp.id, [
      planUpsert({ ...planT, scheduleTimes: ['19:30', '07:30'] }, 1),
      planUpsert({ ...planT, scheduleTimes: ['07:30', '19:30'], discontinuedAt }, 2),
      planUpsert({ ...planT, doseText: '5 mg' }, 1),
      planUpsert({ ...planT, childId: anna.id }, 3),
    ]);
    expect(results.map(status)).toEqual(['applied', 'applied', 'conflict', 'invalid']);
    expect(results[2]).toMatchObject({
      current: { entity: 'medication_plan', data: { version: 3, discontinuedAt } },
    });
    for (const who of [medic, leader]) {
      expect(latest((await pull(who, camp.id)).changes, 'medication_plan', planT.id)).toMatchObject({
        childId: tomas.id,
        scheduleTimes: ['07:30', '19:30'],
        discontinuedAt,
        version: 3,
      });
    }
  });
});

describe('QA: dose events — append-only (given / refused / not here / skipped / undo)', () => {
  it('stores every status of one slot in order, for medic and leader alike', async () => {
    const { camp, medic, leader, planT } = await campWithTwoChildren();
    const base = Date.now() - 10 * 60_000;
    const statuses: DoseEventInput['status'][] = ['absent', 'given', 'undone', 'refused', 'skipped'];
    const doses = statuses.map((s, i) =>
      doseInput(planT, {
        status: s,
        recordedAt: new Date(base + i * 60_000).toISOString(),
        note: s === 'skipped' ? 'Zvracel' : null,
      }),
    );
    const results = await push(leader, camp.id, doses.map(doseRecord));
    expect(results.map(status)).toEqual(Array(5).fill('applied'));
    for (const who of [medic, leader]) {
      const rows = (await pull(who, camp.id)).changes.flatMap((c) =>
        c.entity === 'dose_event' && c.op === 'upsert' ? [c.data] : [],
      );
      expect(rows.map((r) => [r.id, r.status])).toEqual(doses.map((d) => [d.id, d.status]));
      expect(rows.every((r) => r.slotAt === '2026-07-15T17:30:00.000Z')).toBe(true);
    }
  });

  it("accepts the caller's re-send of a dose under a new mutation id once, and refuses it to others", async () => {
    const { camp, medic, leader, planT } = await campWithTwoChildren();
    const dose = doseInput(planT);
    expect((await push(medic, camp.id, [doseRecord(dose)])).map(status)).toEqual(['applied']);
    expect((await push(medic, camp.id, [doseRecord(dose)])).map(status)).toEqual(['applied']);
    expect((await push(leader, camp.id, [doseRecord(dose)])).map(status)).toEqual(['id_taken']);
    const rows = (await pull(medic, camp.id)).changes.filter((c) => c.entity === 'dose_event');
    expect(rows).toHaveLength(1);
  });

  it('refuses a dose that names the plan of another child of the same camp', async () => {
    const { camp, medic, anna, planT } = await campWithTwoChildren();
    const results = await push(medic, camp.id, [doseRecord(doseInput({ ...planT, childId: anna.id }))]);
    expect(results.map(status)).toEqual(['not_found']);
  });
});

describe('QA: diary entries, corrections, ticks and follow-ups — append-only', () => {
  it('accepts a correction of a correction and keeps the whole chain in the pull', async () => {
    const { camp, medic, leader, tomas } = await campWithTwoChildren();
    const original = injuryInput(camp.id, tomas.id, { summary: 'Odřené koleno' });
    const first = injuryInput(camp.id, tomas.id, { supersedesId: original.id, summary: 'Odřený loket' });
    const second = injuryInput(camp.id, tomas.id, { supersedesId: first.id, summary: 'Odřený pravý loket' });
    const results = await push(leader, camp.id, [original, first, second].map(diaryAppend));
    expect(results.map(status)).toEqual(['applied', 'applied', 'applied']);
    const rows = (await pull(medic, camp.id)).changes.flatMap((c) =>
      c.entity === 'diary_entry' && c.op === 'upsert' ? [c.data] : [],
    );
    expect(rows.map((r) => [r.summary, r.supersedesId])).toEqual([
      ['Odřené koleno', null],
      ['Odřený loket', original.id],
      ['Odřený pravý loket', first.id],
    ]);
  });

  it('records day-3 and day-14 follow-ups of a tick and refuses a follow-up of an injury', async () => {
    const { camp, medic, tomas } = await campWithTwoChildren();
    const tick = tickInput(camp.id, tomas.id);
    const injury = injuryInput(camp.id, tomas.id);
    const day3 = followUpInput(camp.id, tomas.id, tick.id);
    const day14 = {
      ...followUpInput(camp.id, tomas.id, tick.id),
      data: { check: 'day14', finding: 'redness' },
    };
    const ofInjury = followUpInput(camp.id, tomas.id, injury.id);
    const results = await push(
      medic,
      camp.id,
      [tick, injury, day3, day14 as DiaryEntryInput, ofInjury].map(diaryAppend),
    );
    expect(results.map(status)).toEqual(['applied', 'applied', 'applied', 'applied', 'invalid']);
    const followUps = (await pull(medic, camp.id)).changes.flatMap((c) =>
      c.entity === 'diary_entry' && c.op === 'upsert' && c.data.kind === 'follow_up' ? [c.data] : [],
    );
    expect(followUps.map((f) => [f.followUpOfId, f.data['check']])).toEqual([
      [tick.id, 'day3'],
      [tick.id, 'day14'],
    ]);
  });

  // QA-API-1 (fixed): a correction may not supersede another child's entry of the same camp.
  it('refuses a correction that supersedes an entry of another child', async () => {
    const { camp, medic, tomas, anna } = await campWithTwoChildren();
    const annasEntry = injuryInput(camp.id, anna.id, { summary: 'Odřené koleno' });
    await push(medic, camp.id, [diaryAppend(annasEntry)]);
    const results = await push(medic, camp.id, [
      diaryAppend(injuryInput(camp.id, tomas.id, { supersedesId: annasEntry.id, summary: 'Oprava' })),
    ]);
    expect(results.map((r) => r.status)).toEqual(['rejected']);
  });

  // QA-API-2 (fixed): a follow-up may not point at another child's tick of the same camp.
  it("refuses a follow-up of another child's tick", async () => {
    const { camp, medic, tomas, anna } = await campWithTwoChildren();
    const annasTick = tickInput(camp.id, anna.id);
    await push(medic, camp.id, [diaryAppend(annasTick)]);
    const results = await push(medic, camp.id, [diaryAppend(followUpInput(camp.id, tomas.id, annasTick.id))]);
    expect(results.map((r) => r.status)).toEqual(['rejected']);
  });

  // QA-API-3 (fixed): a dose review may not resolve another child's dose event of the same camp.
  it("refuses a dose review that resolves another child's dose", async () => {
    const { camp, medic, tomas, planA } = await campWithTwoChildren();
    const annasDose = doseInput(planA);
    await push(medic, camp.id, [doseRecord(annasDose)]);
    const results = await push(medic, camp.id, [
      diaryAppend(doseReviewInput(camp.id, tomas.id, annasDose.id)),
    ]);
    expect(results.map((r) => r.status)).toEqual(['rejected']);
  });
});

describe('QA: append-only in SQL as zdravka_app (no app in front)', () => {
  it('refuses DELETE of doses and UPDATE / DELETE of submissions and reviews, even for the medic', async () => {
    const { camp, medic, planT } = await campWithTwoChildren();
    await push(medic, camp.id, [doseRecord(doseInput(planT))]);
    const prisma = testPrisma();
    try {
      for (const statement of [
        Prisma.sql`delete from public.dose_events where camp_id = ${camp.id}::uuid`,
        Prisma.sql`update public.parent_submissions set payload = '{}' where camp_id = ${camp.id}::uuid`,
        Prisma.sql`delete from public.parent_submissions where camp_id = ${camp.id}::uuid`,
        Prisma.sql`update public.submission_reviews set note = 'x' where camp_id = ${camp.id}::uuid`,
        Prisma.sql`delete from public.submission_reviews where camp_id = ${camp.id}::uuid`,
      ]) {
        await expect(
          withRequestContext(prisma, { kind: 'member', userId: medic.userId }, (tx) =>
            tx.$executeRaw(statement),
          ),
        ).rejects.toThrow(/permission denied/);
      }
    } finally {
      await prisma.$disconnect();
    }
  });
});

describe('QA: same-child references in SQL as zdravka_app (no app in front)', () => {
  it("refuses a correction, a follow-up and a dose review that point at another child's record", async () => {
    const { camp, medic, tomas, anna, planA } = await campWithTwoChildren();
    const annasEntry = injuryInput(camp.id, anna.id);
    const annasTick = tickInput(camp.id, anna.id);
    const annasDose = doseInput(planA);
    await push(medic, camp.id, [doseRecord(annasDose), diaryAppend(annasEntry), diaryAppend(annasTick)]);
    const prisma = testPrisma();
    type Reference = { supersedes?: string; followUpOf?: string; resolvesDose?: string };
    const append = (childId: string, kind: string, ref: Reference) =>
      withRequestContext(
        prisma,
        { kind: 'member', userId: medic.userId },
        (tx) => tx.$executeRaw`
          insert into public.diary_entries (id, camp_id, child_id, kind, occurred_at, summary,
                                            supersedes_id, follow_up_of_id, resolves_dose_event_id,
                                            recorded_by_id, recorded_by_name, device_id, recorded_at)
          values (gen_random_uuid(), ${camp.id}::uuid, ${childId}::uuid, ${kind}::diary_entry_kind, now(), 'x',
                  ${ref.supersedes ?? null}::uuid, ${ref.followUpOf ?? null}::uuid, ${ref.resolvesDose ?? null}::uuid,
                  ${medic.userId}::uuid, 'X', gen_random_uuid(), now())`,
      );
    try {
      const references: [string, Reference][] = [
        ['injury', { supersedes: annasEntry.id }],
        ['follow_up', { followUpOf: annasTick.id }],
        ['dose_review', { resolvesDose: annasDose.id }],
      ];
      for (const [kind, reference] of references) {
        await expect(append(tomas.id, kind, reference)).rejects.toThrow(/of the same child/);
        await expect(append(anna.id, kind, reference)).resolves.toBe(1);
      }
    } finally {
      await prisma.$disconnect();
    }
  });
});

describe('QA: children — delete in SQL (no API path)', () => {
  it('lets only the medic delete a child, and only while no dose or diary record points at it', async () => {
    const { camp, medic, leader, anna, planA } = await campWithTwoChildren();
    await push(medic, camp.id, [doseRecord(doseInput(planA))]);
    const empty = childInput(camp.id, { firstName: 'Omyl', lastName: 'Zápisu' });
    await push(medic, camp.id, [childUpsert(empty)]);
    const prisma = testPrisma();
    const remove = (userId: string, childId: string) =>
      withRequestContext(
        prisma,
        { kind: 'member', userId },
        (tx) => tx.$executeRaw`delete from public.children where id = ${childId}::uuid`,
      );
    try {
      // RLS: a leader's delete matches no row.
      await expect(remove(leader.userId, empty.id)).resolves.toBe(0);
      // Anna has a dose: the append-only records keep her.
      await expect(remove(medic.userId, anna.id)).rejects.toThrow();
      await expect(remove(medic.userId, empty.id)).resolves.toBe(1);
      const change = (await pull(medic, camp.id)).changes.findLast((c) => c.rowId === empty.id);
      expect(change).toMatchObject({ entity: 'child', op: 'delete' });
    } finally {
      await prisma.$disconnect();
    }
  });
});

describe('QA: submission reviews — append, read, scope', () => {
  it('refuses a review of a submission the camp does not have', async () => {
    const { camp, medic } = await campWithTeam();
    const review = (submissionId: string): Mutation => ({
      type: 'review.append',
      mutationId: newId(),
      review: {
        id: newId(),
        campId: camp.id,
        submissionId,
        outcome: 'flagged',
        note: null,
        recordedAt: new Date().toISOString(),
      },
    });
    expect((await push(medic, camp.id, [review(newId())])).map(status)).toEqual(['not_found']);
  });
});
