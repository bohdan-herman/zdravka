import {
  ParentContextResponse,
  ParentLinkDto,
  ParentSubmissionResponse,
  type ParentSubmissionRequest,
} from '@zdravka/contracts';
import { SELF } from 'cloudflare:test';
import { describe, expect, it } from 'vitest';
import { api, campWithTeam, nextIp, type Staff } from '../test/api.ts';
import { BASE } from '../test/auth.ts';
import { childInput, childUpsert, newId, pull, push } from '../test/sync.ts';

/** M5.4 — the parent API: link auth, scope, date rule, idempotency, uploads; M5.1 links. */

async function linkFor(
  medic: Staff,
  campId: string,
  childId: string,
): Promise<{ token: string; id: string }> {
  const res = await api(medic, 'POST', `/camps/${campId}/parent-links`, { childId });
  expect(res.status).toBe(201);
  const link = ParentLinkDto.parse(await res.json());
  const token = new URL(link.url).hash.replace('#t=', '');
  expect(new URL(link.url).pathname).toBe('/f');
  return { token, id: link.id };
}

function asParent(
  token: string,
  method: string,
  path: string,
  body?: unknown,
  headers: Record<string, string> = {},
) {
  return SELF.fetch(`${BASE}/api/v1${path}`, {
    method,
    headers: {
      authorization: `ParentLink ${token}`,
      'cf-connecting-ip': nextIp(),
      ...(body === undefined ? {} : { 'content-type': 'application/json' }),
      ...headers,
    },
    ...(body === undefined ? {} : { body: JSON.stringify(body) }),
  });
}

async function setup() {
  const team = await campWithTeam();
  const child = childInput(team.camp.id, { firstName: 'Eliška', lastName: 'Černá' });
  await push(team.medic, team.camp.id, [childUpsert(child)]);
  const link = await linkFor(team.medic, team.camp.id, child.id);
  return { ...team, child, link };
}

const JPEG = new Uint8Array([0xff, 0xd8, 0xff, 0xe0, 0x00, 0x10, 0x4a, 0x46, 0x49, 0x46]);
const hex = async (bytes: Uint8Array<ArrayBuffer>) =>
  [...new Uint8Array(await crypto.subtle.digest('SHA-256', bytes))]
    .map((b) => b.toString(16).padStart(2, '0'))
    .join('');

/** `PUT /files/{id}` with the raw bytes, as the parent form sends them. */
function putBytes(token: string, id: string, sha256: string, bytes: Uint8Array<ArrayBuffer>) {
  return SELF.fetch(`${BASE}/api/v1/files/${id}`, {
    method: 'PUT',
    headers: {
      authorization: `ParentLink ${token}`,
      'cf-connecting-ip': nextIp(),
      'content-type': 'image/jpeg',
      'x-content-sha256': sha256,
    },
    body: bytes,
  });
}

async function upload(token: string, kind = 'declaration_signature', bytes = JPEG) {
  const id = newId();
  const sha256 = await hex(bytes);
  const announced = await asParent(token, 'POST', '/parent/documents', {
    clientDocumentId: id,
    kind,
    contentType: 'image/jpeg',
    byteSize: bytes.byteLength,
    sha256,
  });
  expect(announced.status).toBe(201);
  const put = await putBytes(token, id, sha256, bytes);
  return { id, sha256, put, bytes };
}

function declaration(signatureDocumentId: string, declarationDate: string): ParentSubmissionRequest {
  return {
    clientSubmissionId: newId(),
    kind: 'declaration',
    payload: {
      schemaVersion: 1,
      declarationDate,
      signerName: 'Petra Černá',
      statements: { noSymptoms: true, noQuarantine: true, noKnownContact: true },
      signature: { method: 'drawn', documentId: signatureDocumentId },
    },
  };
}

describe('parent links and the parent API (M5.1, M5.4)', () => {
  it('shows the parent only a first name and the camp', async () => {
    const { link } = await setup();
    const res = await asParent(link.token, 'GET', '/parent/context');
    expect(res.status).toBe(200);
    const context = ParentContextResponse.parse(await res.json());
    expect(context.child).toEqual({ firstName: 'Eliška' });
    expect(context.camp.name).toBe('Bobří řeka 2026');
  });

  it('answers 401 alike for a revoked, replaced or unknown link', async () => {
    const { medic, camp, child, link } = await setup();
    const second = await linkFor(medic, camp.id, child.id);
    expect((await asParent(link.token, 'GET', '/parent/context')).status).toBe(401);
    expect((await asParent(second.token, 'GET', '/parent/context')).status).toBe(200);
    await api(medic, 'POST', `/camps/${camp.id}/parent-links/${second.id}/revoke`, {});
    expect((await asParent(second.token, 'GET', '/parent/context')).status).toBe(401);
    expect((await asParent('A'.repeat(43), 'GET', '/parent/context')).status).toBe(401);
    expect((await asParent('short', 'GET', '/parent/context')).status).toBe(401);
  });

  it('lets only the medic create links', async () => {
    const { leader, camp, child } = await setup();
    expect((await api(leader, 'POST', `/camps/${camp.id}/parent-links`, { childId: child.id })).status).toBe(
      403,
    );
  });

  it('stores an upload only when type, size, hash and magic bytes agree', async () => {
    const { link } = await setup();
    const ok = await upload(link.token);
    expect(ok.put.status).toBe(200);
    // Same bytes again: still fine (idempotent).
    const again = await putBytes(link.token, ok.id, ok.sha256, ok.bytes);
    expect(again.status).toBe(200);

    const html = new TextEncoder().encode('<script>alert(1)</script>');
    const fake = await upload(link.token, 'other', html);
    expect(fake.put.status).toBe(415);
  });

  it('applies the declaration date rule and is idempotent per clientSubmissionId', async () => {
    const { link, camp, medic, leader } = await setup();
    const signature = await upload(link.token);
    const early = await asParent(
      link.token,
      'POST',
      '/parent/submissions',
      declaration(signature.id, '2026-07-01'),
    );
    expect(early.status).toBe(400);
    expect(await early.json()).toMatchObject({ error: { code: 'too_early' } });

    const request = declaration(signature.id, camp.startsOn);
    const first = await asParent(link.token, 'POST', '/parent/submissions', request);
    expect(first.status).toBe(201);
    const retry = await asParent(link.token, 'POST', '/parent/submissions', request);
    expect(retry.status).toBe(200);
    const created = ParentSubmissionResponse.parse(await first.json());
    expect(await retry.json()).toEqual(created);

    // The inbox reaches the medic's devices only.
    const medicChanges = (await pull(medic, camp.id)).changes.map((change) => change.entity);
    expect(medicChanges).toContain('parent_submission');
    expect(medicChanges).toContain('parent_link');
    const leaderChanges = (await pull(leader, camp.id)).changes.map((change) => change.entity);
    expect(leaderChanges).not.toContain('parent_submission');
    expect(leaderChanges).not.toContain('parent_link');

    // US-15: the medic reviews it through sync; a leader may not.
    const submissionId = created.id;
    const review = () => ({
      type: 'review.append' as const,
      mutationId: newId(),
      review: {
        id: newId(),
        campId: camp.id,
        submissionId,
        outcome: 'accepted' as const,
        note: null,
        recordedAt: new Date().toISOString(),
      },
    });
    expect((await push(medic, camp.id, [review()])).map((r) => r.status)).toEqual(['applied']);
    expect(await push(leader, camp.id, [review()])).toEqual([
      expect.objectContaining({ status: 'rejected', code: 'forbidden' }),
    ]);
  });

  it('refuses a submission that points at another link’s document', async () => {
    const a = await setup();
    const b = await setup();
    const foreign = await upload(b.link.token);
    const res = await asParent(
      a.link.token,
      'POST',
      '/parent/submissions',
      declaration(foreign.id, a.camp.startsOn),
    );
    expect(res.status).toBe(400);
  });

  it('keeps camps apart: links, documents and uploads (tenant isolation)', async () => {
    const a = await setup();
    const b = await setup();
    expect(
      (await api(a.medic, 'POST', `/camps/${b.camp.id}/parent-links`, { childId: b.child.id })).status,
    ).toBe(403);
    expect(
      (await api(a.medic, 'POST', `/camps/${b.camp.id}/parent-links/${b.link.id}/revoke`, {})).status,
    ).toBe(403);
    const foreign = await upload(b.link.token);
    const put = await putBytes(a.link.token, foreign.id, foreign.sha256, foreign.bytes);
    expect(put.status).toBe(404);
  });
});
