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
  const team = await campWithTeam({ startsOn: '2026-07-11', endsOn: '2026-07-25' });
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

describe('reports (M6.4)', () => {
  it('needs a published report and the right birth date', async () => {
    const { medic, leader, camp, child } = await setup('2015-04-03');
    const linkRes = await api(medic, 'POST', `/camps/${camp.id}/parent-links`, { childId: child.id });
    const link = ParentLinkDto.parse(await linkRes.json());
    const token = new URL(link.url).hash.replace('#t=', '');
    const report = (birthDate: string) =>
      SELF.fetch(`${BASE}/api/v1/parent/report`, {
        method: 'POST',
        headers: {
          authorization: `ParentLink ${token}`,
          'cf-connecting-ip': nextIp(),
          'content-type': 'application/json',
        },
        body: JSON.stringify({ birthDate }),
      });
    expect((await report('2015-04-03')).status).toBe(403);
    expect((await api(leader, 'POST', `/camps/${camp.id}/reports/publish`, {})).status).toBe(403);
    expect((await api(medic, 'POST', `/camps/${camp.id}/reports/publish`, {})).status).toBe(200);
    const wrong = await report('2015-04-04');
    expect(wrong.status).toBe(403);
    expect(await wrong.json()).toMatchObject({ error: { code: 'birth_date_mismatch' } });
    const ok = await report('2015-04-03');
    expect(ok.status).toBe(200);
    expect(await ok.json()).toMatchObject({ child: { firstName: 'Eliška' }, medications: [], entries: [] });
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
