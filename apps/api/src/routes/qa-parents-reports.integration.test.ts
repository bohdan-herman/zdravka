import {
  ParentContextResponse,
  ParentLinkDto,
  ParentReportResponse,
  ParentSubmissionResponse,
  type DiaryEntryInput,
  type Mutation,
  type ParentSubmissionRequest,
} from '@zdravka/contracts';
import { env, SELF } from 'cloudflare:test';
import { describe, expect, it } from 'vitest';
import { campPrefix, deletePrefix } from '../server/retention/purge.ts';
import { api, campWithTeam, nextIp, utcDay, type Staff } from '../test/api.ts';
import { BASE } from '../test/auth.ts';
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

/**
 * QA pass (docs/qa/crud-and-filters.md): parent links, submissions and their
 * reviews, the parent report's content and counts, and the retention purge.
 * `it.fails` marks a confirmed bug (QA-API-n in the matrix doc).
 */

const JPEG = new Uint8Array([0xff, 0xd8, 0xff, 0xe0, 0x00, 0x10, 0x4a, 0x46, 0x49, 0x46, 0x00, 0x01]);
const hex = async (bytes: Uint8Array<ArrayBuffer>) =>
  [...new Uint8Array(await crypto.subtle.digest('SHA-256', bytes))]
    .map((b) => b.toString(16).padStart(2, '0'))
    .join('');

async function linkFor(medic: Staff, campId: string, childId: string) {
  const res = await api(medic, 'POST', `/camps/${campId}/parent-links`, { childId });
  expect(res.status).toBe(201);
  const link = ParentLinkDto.parse(await res.json());
  return { id: link.id, token: new URL(link.url).hash.replace('#t=', '') };
}

function asParent(token: string, method: string, path: string, body?: unknown) {
  return SELF.fetch(`${BASE}/api/v1${path}`, {
    method,
    headers: {
      authorization: `ParentLink ${token}`,
      'cf-connecting-ip': nextIp(),
      ...(body === undefined ? {} : { 'content-type': 'application/json' }),
    },
    ...(body === undefined ? {} : { body: JSON.stringify(body) }),
  });
}

function questionnaire(): ParentSubmissionRequest {
  return {
    clientSubmissionId: newId(),
    kind: 'questionnaire',
    payload: {
      schemaVersion: 1,
      guardian: { name: 'Petra Nováková', phone: '+420 777 123 456' },
      insurerCode: '111',
      allergies: 'arašídy',
      conditions: '',
      medicines: [{ name: 'Zyrtec', dose: '10 mg', times: ['19:30'], asNeeded: false }],
      documentIds: [],
    },
  };
}

const review = (campId: string, submissionId: string): Mutation => ({
  type: 'review.append',
  mutationId: newId(),
  review: {
    id: newId(),
    campId,
    submissionId,
    outcome: 'accepted',
    note: null,
    recordedAt: new Date().toISOString(),
  },
});

/** A running camp (left yesterday) with two children and a link for each. */
async function runningCamp() {
  const team = await campWithTeam({ startsOn: utcDay(-1), endsOn: utcDay(12) });
  const tomas = childInput(team.camp.id);
  const anna = childInput(team.camp.id, { firstName: 'Anna', lastName: 'Dvořáková' });
  await push(team.medic, team.camp.id, [childUpsert(tomas), childUpsert(anna)]);
  const tomasLink = await linkFor(team.medic, team.camp.id, tomas.id);
  const annaLink = await linkFor(team.medic, team.camp.id, anna.id);
  return { ...team, tomas, anna, tomasLink, annaLink };
}

describe('QA: parent links — create / read / revoke', () => {
  it('revokes a link once, shows the revocation to medic devices only, and keeps other camps out', async () => {
    const { camp, medic, leader, tomasLink, annaLink } = await runningCamp();
    const other = await campWithTeam();
    expect(
      (await api(leader, 'POST', `/camps/${camp.id}/parent-links/${tomasLink.id}/revoke`, {})).status,
    ).toBe(403);
    expect(
      (await api(other.medic, 'POST', `/camps/${camp.id}/parent-links/${tomasLink.id}/revoke`, {})).status,
    ).toBe(403);
    expect(
      (await api(other.medic, 'POST', `/camps/${other.camp.id}/parent-links/${tomasLink.id}/revoke`, {}))
        .status,
    ).toBe(404);
    expect((await asParent(tomasLink.token, 'GET', '/parent/context')).status).toBe(200);

    expect(
      (await api(medic, 'POST', `/camps/${camp.id}/parent-links/${tomasLink.id}/revoke`, {})).status,
    ).toBe(204);
    expect(
      (await api(medic, 'POST', `/camps/${camp.id}/parent-links/${tomasLink.id}/revoke`, {})).status,
    ).toBe(404);
    expect((await asParent(tomasLink.token, 'GET', '/parent/context')).status).toBe(401);
    // The sibling's link is untouched.
    expect((await asParent(annaLink.token, 'GET', '/parent/context')).status).toBe(200);

    const links = (await pull(medic, camp.id)).changes.flatMap((c) =>
      c.entity === 'parent_link' && c.op === 'upsert' ? [c.data] : [],
    );
    const latestById = new Map(links.map((link) => [link.id, link]));
    expect(latestById.get(tomasLink.id)?.revokedAt).toEqual(expect.stringMatching(/^\d{4}-/));
    expect(latestById.get(annaLink.id)?.revokedAt).toBeNull();
    expect((await pull(leader, camp.id)).changes.some((c) => c.entity === 'parent_link')).toBe(false);
  });
});

describe('QA: parent submissions and reviews — create / read / append-only review', () => {
  it('files a questionnaire under the link’s child, shows it to the medic only, and lets only this camp review it', async () => {
    const { camp, medic, leader, tomas, tomasLink } = await runningCamp();
    const before = ParentContextResponse.parse(
      await (await asParent(tomasLink.token, 'GET', '/parent/context')).json(),
    );
    expect(before.submitted.questionnaire).toBeNull();
    expect(before.open).toMatchObject({ questionnaire: true, report: false });

    const sent = await asParent(tomasLink.token, 'POST', '/parent/submissions', questionnaire());
    expect(sent.status).toBe(201);
    const { id: submissionId } = ParentSubmissionResponse.parse(await sent.json());
    const after = ParentContextResponse.parse(
      await (await asParent(tomasLink.token, 'GET', '/parent/context')).json(),
    );
    expect(after.submitted.questionnaire).toEqual(expect.stringMatching(/^\d{4}-/));

    const rows = (await pull(medic, camp.id)).changes.flatMap((c) =>
      c.entity === 'parent_submission' && c.op === 'upsert' ? [c.data] : [],
    );
    expect(rows).toEqual([
      expect.objectContaining({
        id: submissionId,
        childId: tomas.id,
        parentLinkId: tomasLink.id,
        kind: 'questionnaire',
      }),
    ]);
    expect((await pull(leader, camp.id)).changes.some((c) => c.entity === 'parent_submission')).toBe(false);

    const other = await campWithTeam();
    expect(
      (await push(other.medic, other.camp.id, [review(other.camp.id, submissionId)])).map((r) => r.status),
    ).toEqual(['rejected']);
    const results = await push(medic, camp.id, [
      review(camp.id, submissionId),
      review(camp.id, submissionId),
    ]);
    expect(results.map((r) => r.status)).toEqual(['applied', 'applied']);
    const reviews = (await pull(medic, camp.id)).changes.filter((c) => c.entity === 'submission_review');
    expect(reviews).toHaveLength(2);
    expect((await pull(leader, camp.id)).changes.some((c) => c.entity === 'submission_review')).toBe(false);
  });

  // QA-API-4 (fixed): once the camp is over, the server refuses a questionnaire, as /parent/context announces.
  it('refuses a questionnaire once the camp is over, as the parent context announces', async () => {
    const team = await campWithTeam({ startsOn: utcDay(-20), endsOn: utcDay(-2) });
    const child = childInput(team.camp.id);
    await push(team.medic, team.camp.id, [childUpsert(child)]);
    const link = await linkFor(team.medic, team.camp.id, child.id);
    const context = ParentContextResponse.parse(
      await (await asParent(link.token, 'GET', '/parent/context')).json(),
    );
    expect(context.open.questionnaire).toBe(false);
    const sent = await asParent(link.token, 'POST', '/parent/submissions', questionnaire());
    expect(sent.status).toBe(409);
    expect(await sent.json()).toMatchObject({ error: { code: 'camp_closed' } });
  });
});

/** An ended camp (default dates) with Tomáš and Anna, their plans, and a published report. */
async function reportCamp() {
  const team = await campWithTeam();
  const tomas = childInput(team.camp.id, { birthDate: '2016-05-03' });
  const anna = childInput(team.camp.id, {
    firstName: 'Anna',
    lastName: 'Dvořáková',
    birthDate: '2015-01-20',
  });
  const zyrtec = planInput(team.camp.id, tomas.id, { scheduleTimes: ['07:30', '19:30'] });
  const ventolin = planInput(team.camp.id, anna.id, { drugName: 'Ventolin' });
  await push(team.medic, team.camp.id, [
    childUpsert(tomas),
    childUpsert(anna),
    planUpsert(zyrtec),
    planUpsert(ventolin),
  ]);
  const link = await linkFor(team.medic, team.camp.id, tomas.id);
  const report = async () => {
    expect((await api(team.medic, 'POST', `/camps/${team.camp.id}/reports/publish`, {})).status).toBe(200);
    const res = await asParent(link.token, 'POST', '/parent/report', { birthDate: tomas.birthDate });
    expect(res.status).toBe(200);
    return ParentReportResponse.parse(await res.json());
  };
  return { ...team, tomas, anna, zyrtec, ventolin, report };
}

const at = (minutesAgo: number) => new Date(Date.now() - minutesAgo * 60_000).toISOString();
const SLOT_1 = '2026-08-03T05:30:00.000Z';
const SLOT_2 = '2026-08-03T17:30:00.000Z';

describe('QA: parent report — what the family sees', () => {
  it('lists only this child’s visible, current entries and counts plain given / refused doses', async () => {
    const { camp, medic, leader, tomas, anna, zyrtec, ventolin, report } = await reportCamp();
    const injury = injuryInput(camp.id, tomas.id, { summary: 'Odřené koleno', occurredAt: at(300) });
    const corrected = injuryInput(camp.id, tomas.id, {
      supersedesId: injury.id,
      summary: 'Odřený loket',
      occurredAt: at(300),
    });
    const hidden = {
      ...injuryInput(camp.id, tomas.id, { summary: 'Interní poznámka' }),
      parentVisible: false,
    };
    const annas = injuryInput(camp.id, anna.id, { summary: 'Annin úraz' });
    const given = doseInput(zyrtec, { slotAt: SLOT_1, status: 'given', recordedAt: at(20) });
    const doseReview: DiaryEntryInput = {
      id: newId(),
      campId: camp.id,
      childId: tomas.id,
      kind: 'dose_review',
      occurredAt: at(10),
      recordedAt: at(10),
      summary: 'Podána jedna dávka',
      details: null,
      supersedesId: null,
      parentVisible: true,
      resolvesDoseEventId: given.id,
      data: { outcome: 'one_dose_given' },
    };
    const results = await push(medic, camp.id, [
      diaryAppend(injury),
      diaryAppend(corrected),
      diaryAppend(hidden),
      diaryAppend(annas),
      doseRecord(given),
      doseRecord(doseInput(zyrtec, { slotAt: SLOT_2, status: 'refused', recordedAt: at(19) })),
      doseRecord(
        doseInput(zyrtec, { slotAt: '2026-08-04T05:30:00.000Z', status: 'absent', recordedAt: at(18) }),
      ),
      doseRecord(doseInput(ventolin, { status: 'given', recordedAt: at(17) })),
      diaryAppend(doseReview),
    ]);
    expect(results.every((r) => r.status === 'applied')).toBe(true);
    // Leaders write records too, but the report is the medic's to publish.
    expect((await api(leader, 'POST', `/camps/${camp.id}/reports/publish`, {})).status).toBe(403);

    const body = await report();
    expect(body.child).toEqual({ firstName: tomas.firstName });
    expect(body.entries.map((e) => e.summary)).toEqual(['Odřený loket']);
    expect(body.medications).toEqual([
      { drugName: 'Zyrtec', doseText: '10 mg', asNeeded: false, given: 1, refused: 1 },
    ]);
  });

  // QA-API-5 (fixed): a slot recorded again ("latest record wins", US-06) is counted once.
  it('counts a corrected slot once, by its latest record (refused, then given)', async () => {
    const { camp, medic, zyrtec, report } = await reportCamp();
    await push(medic, camp.id, [
      doseRecord(doseInput(zyrtec, { slotAt: SLOT_1, status: 'refused', recordedAt: at(30) })),
      doseRecord(doseInput(zyrtec, { slotAt: SLOT_1, status: 'given', recordedAt: at(20) })),
    ]);
    expect((await report()).medications[0]).toMatchObject({ given: 1, refused: 0 });
  });

  // QA-API-6 (fixed): undoing a refusal cancels only that refusal, not a given dose of another slot.
  it('lets an undo cancel only its own slot (undo of a refusal)', async () => {
    const { camp, medic, zyrtec, report } = await reportCamp();
    await push(medic, camp.id, [
      doseRecord(doseInput(zyrtec, { slotAt: SLOT_1, status: 'given', recordedAt: at(30) })),
      doseRecord(doseInput(zyrtec, { slotAt: SLOT_2, status: 'refused', recordedAt: at(20) })),
      doseRecord(doseInput(zyrtec, { slotAt: SLOT_2, status: 'undone', recordedAt: at(19) })),
    ]);
    expect((await report()).medications[0]).toMatchObject({ given: 1, refused: 0 });
  });

  // QA-API-8 (fixed, root cause of QA-API-5): a double dose resolved as "one dose given" reports one.
  it('counts one given dose for a slot two phones recorded, once resolved as one dose', async () => {
    const { camp, medic, leader, tomas, zyrtec, report } = await reportCamp();
    const first = doseInput(zyrtec, { slotAt: SLOT_1, status: 'given', recordedAt: at(30) });
    await push(medic, camp.id, [doseRecord(first)]);
    await push(leader, camp.id, [
      doseRecord(doseInput(zyrtec, { slotAt: SLOT_1, status: 'given', recordedAt: at(29) })),
    ]);
    await push(medic, camp.id, [
      diaryAppend({
        id: newId(),
        campId: camp.id,
        childId: tomas.id,
        kind: 'dose_review',
        occurredAt: at(10),
        recordedAt: at(10),
        summary: 'Podána jedna dávka',
        details: null,
        supersedesId: null,
        parentVisible: true,
        resolvesDoseEventId: first.id,
        data: { outcome: 'one_dose_given' },
      }),
    ]);
    expect((await report()).medications[0]).toMatchObject({ given: 1, refused: 0 });
  });

  // QA-API-7 (fixed): a correction marked "not for parents" still retires the original in the report.
  it('does not show an entry that was corrected, even when the correction is internal', async () => {
    const { camp, medic, tomas, report } = await reportCamp();
    const original = injuryInput(camp.id, tomas.id, { summary: 'Zlomená ruka' });
    const correction = {
      ...injuryInput(camp.id, tomas.id, { supersedesId: original.id, summary: 'Jen naražená ruka' }),
      parentVisible: false,
    };
    await push(medic, camp.id, [diaryAppend(original), diaryAppend(correction)]);
    expect((await report()).entries.map((e) => e.summary)).not.toContain('Zlomená ruka');
  });
});

describe('QA: retention purge — delete of a whole camp', () => {
  it('purges a camp past its retention: rows, files, links and members are gone', async () => {
    // Ended ~290 days ago: purge_after (end + 6 months) is in the past.
    const team = await campWithTeam({ startsOn: utcDay(-300), endsOn: utcDay(-290) });
    const { camp, medic, leader } = team;
    const child = childInput(camp.id);
    const plan = planInput(camp.id, child.id);
    await push(medic, camp.id, [
      childUpsert(child),
      planUpsert(plan),
      doseRecord(doseInput(plan)),
      diaryAppend(injuryInput(camp.id, child.id)),
    ]);
    const link = await linkFor(medic, camp.id, child.id);
    const documentId = newId();
    const sha256 = await hex(JPEG);
    expect(
      (
        await api(medic, 'POST', `/camps/${camp.id}/documents`, {
          id: documentId,
          childId: child.id,
          kind: 'insurance_card',
          contentType: 'image/jpeg',
          byteSize: JPEG.byteLength,
          sha256,
        })
      ).status,
    ).toBe(201);
    const put = await SELF.fetch(`${BASE}/api/v1/files/${documentId}`, {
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
    expect((await env.FILES.list({ prefix: campPrefix(camp.id) })).objects).toHaveLength(1);

    // The cron's steps for this one camp (runRetention would also purge other due camps of the database).
    const objects = await deletePrefix(env.FILES, campPrefix(camp.id));
    expect(objects).toBe(1);
    const prisma = testPrisma();
    try {
      const purged = await prisma.$queryRaw<{ purge_camp: boolean }[]>`
        select app.purge_camp(${camp.id}::uuid, ${objects}::int)`;
      expect(purged[0]?.purge_camp).toBe(true);
    } finally {
      await prisma.$disconnect();
    }

    expect((await env.FILES.list({ prefix: campPrefix(camp.id) })).objects).toHaveLength(0);
    for (const who of [medic, leader]) {
      const res = await api(who, 'GET', `/sync/pull?campId=${camp.id}&cursor=0&epoch=0`);
      // G-5: a purged camp is gone (architecture § 8.4); the device wipes it on 410 (and on 403).
      expect(res.status).toBe(410);
      expect(await res.json()).toMatchObject({ error: { code: 'gone' } });
      expect((await api(who, 'GET', `/camps/${camp.id}`)).status).toBe(403);
    }
    expect((await asParent(link.token, 'GET', '/parent/context')).status).toBe(401);
    expect((await api(medic, 'GET', `/files/${documentId}`)).status).toBe(404);
  });
});
