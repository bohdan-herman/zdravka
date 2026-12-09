import type { DiaryEntryInput } from '@zdravka/contracts';
import { describe, expect, it } from 'vitest';
import { campWithTeam } from '../test/api.ts';
import { Prisma } from '../generated/prisma/client.ts';
import { testPrisma } from '../test/db.ts';
import { childInput, childUpsert, diaryAppend, injuryInput, newId, push } from '../test/sync.ts';
import { withRequestContext } from './db/request-context.ts';

/**
 * M4 — diary rules in Postgres: corrections and follow-ups stay inside one
 * camp (same-camp trigger), and entries are append-only (T-17).
 */

function tickInput(campId: string, childId: string): DiaryEntryInput {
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
  };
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

describe('diary entries (M4)', () => {
  it('records a tick, its correction and its follow-up', async () => {
    const { camp, medic } = await campWithTeam();
    const child = childInput(camp.id);
    const tick = tickInput(camp.id, child.id);
    const corrected = { ...tickInput(camp.id, child.id), supersedesId: tick.id };
    const results = await push(medic, camp.id, [
      childUpsert(child),
      diaryAppend(tick),
      diaryAppend(corrected),
      diaryAppend(followUpInput(camp.id, child.id, tick.id)),
    ]);
    expect(results.map((r) => r.status)).toEqual(['applied', 'applied', 'applied', 'applied']);
  });

  it('rejects a correction or follow-up pointing into another camp', async () => {
    const a = await campWithTeam();
    const b = await campWithTeam();
    const childA = childInput(a.camp.id);
    const childB = childInput(b.camp.id);
    const tickB = tickInput(b.camp.id, childB.id);
    await push(b.medic, b.camp.id, [childUpsert(childB), diaryAppend(tickB)]);

    const results = await push(a.medic, a.camp.id, [
      childUpsert(childA),
      diaryAppend(injuryInput(a.camp.id, childA.id, { supersedesId: tickB.id })),
      diaryAppend(followUpInput(a.camp.id, childA.id, tickB.id)),
    ]);
    expect(results.map((r) => r.status)).toEqual(['applied', 'rejected', 'rejected']);
  });

  it('enforces the same-camp rule in SQL, without the application in front', async () => {
    const a = await campWithTeam();
    const b = await campWithTeam();
    const childA = childInput(a.camp.id);
    const childB = childInput(b.camp.id);
    const tickB = tickInput(b.camp.id, childB.id);
    const injuryA = injuryInput(a.camp.id, childA.id);
    await push(b.medic, b.camp.id, [childUpsert(childB), diaryAppend(tickB)]);
    await push(a.medic, a.camp.id, [childUpsert(childA), diaryAppend(injuryA)]);

    const prisma = testPrisma();
    const insert = (supersedesId: string | null, followUpOfId: string | null, kind: string) =>
      withRequestContext(
        prisma,
        { kind: 'member', userId: a.medic.userId },
        (tx) =>
          tx.$executeRaw`insert into public.diary_entries
          (id, camp_id, child_id, kind, occurred_at, summary, data, supersedes_id, follow_up_of_id,
           recorded_by_id, recorded_by_name, device_id, recorded_at)
          values (${newId()}::uuid, ${a.camp.id}::uuid, ${childA.id}::uuid, ${kind}::diary_entry_kind,
                  now(), 'x', '{}'::jsonb, ${supersedesId}::uuid, ${followUpOfId}::uuid,
                  ${a.medic.userId}::uuid, 'Test', ${newId()}::uuid, now())`,
      );
    // Another camp's entry is invisible under RLS and refused by the trigger either way.
    await expect(insert(tickB.id, null, 'observation')).rejects.toThrow();
    await expect(insert(null, tickB.id, 'follow_up')).rejects.toThrow();
    // A follow-up must point at a tick, not at an injury of the same camp.
    await expect(insert(null, injuryA.id, 'follow_up')).rejects.toThrow();
    await expect(insert(injuryA.id, null, 'observation')).resolves.toBe(1);
  });

  it('never updates or deletes an entry, even its correction chain', async () => {
    const { camp, medic } = await campWithTeam();
    const child = childInput(camp.id);
    const tick = tickInput(camp.id, child.id);
    await push(medic, camp.id, [childUpsert(child), diaryAppend(tick)]);
    const prisma = testPrisma();
    // The app role has no UPDATE or DELETE grant, so Postgres refuses before any trigger runs.
    for (const statement of [
      Prisma.sql`update public.diary_entries set summary = 'x' where id = ${tick.id}::uuid`,
      Prisma.sql`delete from public.diary_entries where id = ${tick.id}::uuid`,
    ]) {
      await expect(
        withRequestContext(prisma, { kind: 'member', userId: medic.userId }, (tx) =>
          tx.$executeRaw(statement),
        ),
      ).rejects.toThrow(/permission denied/);
    }
    // Behind the grants, the append-only trigger guards against the owner role too.
    const triggers = await prisma.$queryRaw<{ tgname: string }[]>`
      select tgname from pg_trigger
      where tgrelid = 'public.diary_entries'::regclass and tgfoid = 'app.forbid_update_delete'::regproc`;
    expect(triggers.map((t) => t.tgname)).toEqual(['diary_entries_append_only']);
  });
});
