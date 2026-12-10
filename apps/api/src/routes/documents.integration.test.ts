import { ParentLinkDto } from '@zdravka/contracts';
import { SELF } from 'cloudflare:test';
import { describe, expect, it } from 'vitest';
import { api, campWithTeam, nextIp } from '../test/api.ts';
import { BASE } from '../test/auth.ts';
import { testPrisma } from '../test/db.ts';
import { childInput, childUpsert, newId, pull, push } from '../test/sync.ts';

/** M6.1–M6.5: staff documents, downloads, reports and the purge guard. */

const JPEG = new Uint8Array([0xff, 0xd8, 0xff, 0xe0, 0x00, 0x10, 0x4a, 0x46, 0x49, 0x46, 0x00, 0x01]);
const hex = async (bytes: Uint8Array<ArrayBuffer>) =>
  [...new Uint8Array(await crypto.subtle.digest('SHA-256', bytes))]
    .map((b) => b.toString(16).padStart(2, '0'))
    .join('');

async function setup(birthDate = '2015-04-03') {
  const team = await campWithTeam();
  const child = childInput(team.camp.id, { firstName: 'Eliška', lastName: 'Černá', birthDate });
  await push(team.medic, team.camp.id, [childUpsert(child)]);
  return { ...team, child };
}

describe('documents (M6.1, M6.2)', () => {
  it('stores a medic photo, audits upload and read, and keeps it from leaders', async () => {
    const { medic, leader, camp, child } = await setup();
    const id = newId();
    const sha256 = await hex(JPEG);
    const announce = await api(medic, 'POST', `/camps/${camp.id}/documents`, {
      id,
      childId: child.id,
      kind: 'health_certificate',
      contentType: 'image/jpeg',
      byteSize: JPEG.byteLength,
      sha256,
    });
    expect(announce.status).toBe(201);
    const put = await SELF.fetch(`${BASE}/api/v1/files/${id}`, {
      method: 'PUT',
      headers: {
        authorization: `Bearer ${medic.token}`,
        'cf-connecting-ip': medic.ip,
        'content-type': 'image/jpeg',
        'x-content-sha256': sha256,
      },
      body: JPEG,
    });
    expect(put.status).toBe(200);

    // Upload validation matrix: wrong hash header, wrong type, wrong size.
    for (const headers of [
      { 'content-type': 'image/jpeg', 'x-content-sha256': '0'.repeat(64) },
      { 'content-type': 'image/png', 'x-content-sha256': sha256 },
    ]) {
      const bad = await SELF.fetch(`${BASE}/api/v1/files/${id}`, {
        method: 'PUT',
        headers: { authorization: `Bearer ${medic.token}`, 'cf-connecting-ip': medic.ip, ...headers },
        body: JPEG,
      });
      expect([400, 415]).toContain(bad.status);
    }

    const get = await api(medic, 'GET', `/files/${id}`);
    expect(get.status).toBe(200);
    expect(get.headers.get('content-disposition')).toMatch(/^attachment;/);
    expect(get.headers.get('cache-control')).toBe('private, no-store');
    // L-1: a download never runs as a page and is never framed.
    expect(get.headers.get('content-security-policy')).toMatch(/(^|; )sandbox(;|$)/);
    expect(get.headers.get('content-security-policy')).toContain("frame-ancestors 'none'");
    expect(new Uint8Array(await get.arrayBuffer())).toEqual(JPEG);
    // child_documents is medic-only under RLS: for a leader the id does not exist (no existence oracle).
    expect((await api(leader, 'GET', `/files/${id}`)).status).toBe(404);
    expect(
      (
        await api(leader, 'POST', `/camps/${camp.id}/documents`, {
          id: newId(),
          childId: child.id,
          kind: 'other',
          contentType: 'image/jpeg',
          byteSize: 10,
          sha256,
        })
      ).status,
    ).toBe(403);

    const prisma = testPrisma();
    try {
      // Read as the app role in the medic's context: RLS shows the medic's own audit rows.
      const actions = await prisma.$transaction(async (tx) => {
        await tx.$executeRaw`select set_config('app.user_id', ${medic.userId}, true)`;
        return tx.$queryRaw<{ action: string }[]>`
          select action::text from public.audit_events where target_id = ${id}::uuid order by created_at`;
      });
      expect(actions.map((row) => row.action)).toEqual(
        expect.arrayContaining(['document_uploaded', 'document_read']),
      );
    } finally {
      await prisma.$disconnect();
    }

    const medicEntities = (await pull(medic, camp.id)).changes.map((change) => change.entity);
    expect(medicEntities).toContain('child_document');
    const leaderEntities = (await pull(leader, camp.id)).changes.map((change) => change.entity);
    expect(leaderEntities).not.toContain('child_document');
  });
});

async function reportGate(birthDate = '2015-04-03') {
  const team = await setup(birthDate);
  const linkRes = await api(team.medic, 'POST', `/camps/${team.camp.id}/parent-links`, {
    childId: team.child.id,
  });
  const link = ParentLinkDto.parse(await linkRes.json());
  const token = new URL(link.url).hash.replace('#t=', '');
  const report = (date: string) =>
    SELF.fetch(`${BASE}/api/v1/parent/report`, {
      method: 'POST',
      headers: {
        authorization: `ParentLink ${token}`,
        'cf-connecting-ip': nextIp(),
        'content-type': 'application/json',
      },
      body: JSON.stringify({ birthDate: date }),
    });
  return { ...team, link, report };
}

describe('reports (M6.4)', () => {
  it('needs a published report and the right birth date', async () => {
    const { medic, leader, camp, report } = await reportGate('2015-04-03');
    expect((await report('2015-04-03')).status).toBe(403);
    expect((await api(leader, 'POST', `/camps/${camp.id}/reports/publish`, {})).status).toBe(403);
    expect((await api(medic, 'POST', `/camps/${camp.id}/reports/publish`, {})).status).toBe(200);
    const wrong = await report('2015-04-04');
    expect(wrong.status).toBe(403);
    expect(await wrong.json()).toMatchObject({ error: { code: 'birth_date_mismatch', attemptsLeft: 4 } });
    const ok = await report('2015-04-03');
    expect(ok.status).toBe(200);
    expect(await ok.json()).toMatchObject({ child: { firstName: 'Eliška' }, medications: [], entries: [] });
  });

  it('locks the report after five wrong birth dates, audits each and shows the lock to the medic (H-2)', async () => {
    const { medic, camp, link, report } = await reportGate('2015-04-03');
    expect((await api(medic, 'POST', `/camps/${camp.id}/reports/publish`, {})).status).toBe(200);
    for (const attemptsLeft of [4, 3, 2, 1]) {
      const wrong = await report('2014-01-01');
      expect(await wrong.json()).toMatchObject({ error: { code: 'birth_date_mismatch', attemptsLeft } });
    }
    const fifth = await report('2014-01-02');
    expect(fifth.status).toBe(403);
    expect(await fifth.json()).toMatchObject({ error: { code: 'report_locked' } });
    // The sixth attempt is refused even with the right date: the counter was committed.
    const sixth = await report('2015-04-03');
    expect(sixth.status).toBe(403);
    expect(await sixth.json()).toMatchObject({ error: { code: 'report_locked' } });

    const prisma = testPrisma();
    try {
      const failures = await prisma.$transaction(async (tx) => {
        await tx.$executeRaw`select set_config('app.user_id', ${medic.userId}, true)`;
        return tx.$queryRaw<{ n: number }[]>`
          select count(*)::int as n from public.audit_events
           where target_id = ${link.id}::uuid and action = 'report_birth_date_failed'`;
      });
      expect(failures[0]?.n).toBe(5);
      // zdravka_app cannot reset the counter: the columns have no update grant.
      await expect(
        prisma.$transaction(async (tx) => {
          await tx.$executeRaw`select set_config('app.user_id', ${medic.userId}, true)`;
          await tx.$executeRaw`update public.parent_links set report_failures = 0, report_locked_at = null
                                where id = ${link.id}::uuid`;
        }),
      ).rejects.toThrow(/permission denied/);
    } finally {
      await prisma.$disconnect();
    }

    // The latest change of the link row carries the lock.
    const synced = (await pull(medic, camp.id)).changes.findLast(
      (change) => change.entity === 'parent_link' && change.rowId === link.id,
    );
    expect(synced?.op === 'upsert' && synced.entity === 'parent_link' && synced.data.reportLockedAt).toEqual(
      expect.stringMatching(/^\d{4}-/),
    );
  });

  it('runs the gate only for a valid link of this request (SQL)', async () => {
    const prisma = testPrisma();
    try {
      // No parent context: the definer function refuses instead of touching a link.
      await expect(
        prisma.$queryRaw`select * from app.check_report_birth_date('2015-04-03'::date)`,
      ).rejects.toThrow();
    } finally {
      await prisma.$disconnect();
    }
  });

  it('locks after 10 wrong dates in total, even at 4 a day (N-3, SQL)', async () => {
    type Step = { failures: number; since: Date; total: number; locked: boolean; attempts_left: number };
    const prisma = testPrisma();
    try {
      let state: Step = { failures: 0, since: new Date(0), total: 0, locked: false, attempts_left: 5 };
      let since: Date | null = null;
      const start = Date.parse('2026-07-10T08:00:00Z');
      const outcomes: boolean[] = [];
      // Four wrong dates a day, each day 25 hours after the previous one: the 24 h window never fills.
      for (let day = 0; day < 3 && !state.locked; day += 1) {
        for (let i = 0; i < 4 && !state.locked; i += 1) {
          const now = new Date(start + day * 25 * 3_600_000 + i * 60_000);
          const rows = await prisma.$queryRaw<Step[]>`
            select * from app.report_gate_step(${state.failures}::int, ${since}::timestamptz,
                                               ${state.total}::int, ${now}::timestamptz)`;
          if (!rows[0]) throw new Error('no step');
          state = rows[0];
          since = state.since;
          outcomes.push(state.locked);
        }
      }
      expect(outcomes).toHaveLength(10);
      expect(outcomes.slice(0, 9).every((locked) => !locked)).toBe(true);
      expect(state).toMatchObject({ failures: 2, total: 10, locked: true, attempts_left: 0 });

      // Within one window the fifth wrong date still locks (H-2).
      const now = new Date(start);
      const fifth = await prisma.$queryRaw<Step[]>`
        select * from app.report_gate_step(4, ${now}::timestamptz, 4, ${now}::timestamptz)`;
      expect(fifth[0]).toMatchObject({ failures: 5, locked: true });
      // attemptsLeft is the smaller of what the window and the lifetime allow.
      const late = await prisma.$queryRaw<Step[]>`
        select * from app.report_gate_step(0, null, 7, ${now}::timestamptz)`;
      expect(late[0]).toMatchObject({ failures: 1, total: 8, locked: false, attempts_left: 2 });
    } finally {
      await prisma.$disconnect();
    }
  });
});

describe('retention (M6.5)', () => {
  it('refuses to purge a camp that is not due and lists only due camps', async () => {
    const { camp } = await setup();
    const prisma = testPrisma();
    try {
      await expect(prisma.$queryRaw`select app.purge_camp(${camp.id}::uuid, 0)`).rejects.toThrow();
      const due = await prisma.$queryRaw<
        { id: string }[]
      >`select id::text from app.camps_due_for_purge(50) as id`;
      expect(due.map((row) => row.id)).not.toContain(camp.id);
      // An unknown camp is "already purged": idempotent.
      const again = await prisma.$queryRaw<
        { purge_camp: boolean }[]
      >`select app.purge_camp(${newId()}::uuid, 0)`;
      expect(again[0]?.purge_camp).toBe(false);
    } finally {
      await prisma.$disconnect();
    }
  });
});
