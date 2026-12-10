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

/**
 * A Europe/Prague calendar date `days` from today. The server dates
 * declarations by its own clock in the camp's zone (H-1), so camps in these
 * tests are placed around the real today.
 */
function pragueDay(days: number): string {
  const today = new Intl.DateTimeFormat('en-CA', { timeZone: 'Europe/Prague' }).format(new Date());
  const date = new Date(`${today}T12:00:00Z`);
  date.setUTCDate(date.getUTCDate() + days);
  return date.toISOString().slice(0, 10);
}

/** By default the camp leaves tomorrow: today is the first day a declaration may be signed. */
async function setup(
  dates: { startsOn: string; endsOn: string } = { startsOn: pragueDay(1), endsOn: pragueDay(14) },
) {
  const team = await campWithTeam(dates);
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

  it('accepts at most 20 new submissions per link a day; retries still answer (L-16)', async () => {
    const { link } = await setup();
    const questionnaire = (): ParentSubmissionRequest => ({
      clientSubmissionId: newId(),
      kind: 'questionnaire',
      payload: {
        schemaVersion: 1,
        guardian: { name: 'Petra Černá', phone: '+420 601 234 567' },
        insurerCode: '111',
        allergies: '',
        conditions: '',
        medicines: [],
        documentIds: [],
      },
    });
    const first = questionnaire();
    expect((await asParent(link.token, 'POST', '/parent/submissions', first)).status).toBe(201);
    for (let i = 1; i < 20; i += 1) {
      expect((await asParent(link.token, 'POST', '/parent/submissions', questionnaire())).status).toBe(201);
    }
    const over = await asParent(link.token, 'POST', '/parent/submissions', questionnaire());
    expect(over.status).toBe(429);
    expect(await over.json()).toMatchObject({ error: { code: 'quota_exceeded' } });
    // A retry of an accepted submission is not a new one.
    expect((await asParent(link.token, 'POST', '/parent/submissions', first)).status).toBe(200);
  });

  it('limits a link to 6 documents and 40 MiB (M-1)', async () => {
    const { link } = await setup();
    const announce = (byteSize: number) =>
      asParent(link.token, 'POST', '/parent/documents', {
        clientDocumentId: newId(),
        kind: 'other',
        contentType: 'image/jpeg',
        byteSize,
        sha256: 'a'.repeat(64),
      });
    const big = 7 * 1024 * 1024; // five of them leave 5 MiB
    for (let i = 0; i < 5; i += 1) expect((await announce(big)).status).toBe(201);
    const overBytes = await announce(big);
    expect(overBytes.status).toBe(409);
    expect(await overBytes.json()).toMatchObject({ error: { code: 'too_many_documents' } });
    expect((await announce(100)).status).toBe(201);
    const overCount = await announce(100);
    expect(overCount.status).toBe(409);
    expect(await overCount.json()).toMatchObject({ error: { code: 'too_many_documents' } });
  });

  it('refuses a body whose length differs from the announced size before reading it (L-4)', async () => {
    const { link } = await setup();
    const id = newId();
    const sha256 = await hex(JPEG);
    await asParent(link.token, 'POST', '/parent/documents', {
      clientDocumentId: id,
      kind: 'other',
      contentType: 'image/jpeg',
      byteSize: JPEG.byteLength,
      sha256,
    });
    const longer = new Uint8Array([...JPEG, 0, 0, 0]);
    expect((await putBytes(link.token, id, sha256, longer)).status).toBe(400);
    expect((await putBytes(link.token, id, sha256, JPEG)).status).toBe(200);
  });

  it('reads a slow body outside any transaction: the link stays usable and the upload succeeds (N-1)', async () => {
    const { link } = await setup();
    const id = newId();
    const sha256 = await hex(JPEG);
    await asParent(link.token, 'POST', '/parent/documents', {
      clientDocumentId: id,
      kind: 'other',
      contentType: 'image/jpeg',
      byteSize: JPEG.byteLength,
      sha256,
    });
    // The body arrives only after the link was used again, or after 8 s (longer than
    // the 5 s transaction timeout) if that request is stuck behind a held row lock.
    // A fixed-length stream keeps Content-Length, so bodyLimit does not buffer it first.
    const body = new FixedLengthStream(JPEG.byteLength);
    let release = () => {};
    const released = new Promise<void>((resolve) => (release = resolve));
    const fallback = setTimeout(release, 8_000);
    const writing = released.then(async () => {
      const writer = body.writable.getWriter();
      await writer.write(JPEG);
      await writer.close();
    });
    const put = SELF.fetch(`${BASE}/api/v1/files/${id}`, {
      method: 'PUT',
      headers: {
        authorization: `ParentLink ${link.token}`,
        'cf-connecting-ip': nextIp(),
        'content-type': 'image/jpeg',
        'x-content-sha256': sha256,
      },
      body: body.readable,
    });
    await new Promise((resolve) => setTimeout(resolve, 500));

    const started = Date.now();
    const context = await asParent(link.token, 'GET', '/parent/context');
    const waited = Date.now() - started;
    release();
    clearTimeout(fallback);

    expect(context.status).toBe(200);
    expect(waited).toBeLessThan(2_000);
    await writing;
    expect((await put).status).toBe(200);
  }, 20_000);

  it('dates a declaration by the server clock, whatever date the client claims (H-1)', async () => {
    // Ten days before departure the client claims the departure day: still too early.
    const early = await setup({ startsOn: pragueDay(10), endsOn: pragueDay(20) });
    const earlySignature = await upload(early.link.token);
    const tooEarly = await asParent(
      early.link.token,
      'POST',
      '/parent/submissions',
      declaration(earlySignature.id, early.camp.startsOn),
    );
    expect(tooEarly.status).toBe(400);
    expect(await tooEarly.json()).toMatchObject({ error: { code: 'too_early' } });

    // Two days after departure a back-dated claim is refused as well.
    const late = await setup({ startsOn: pragueDay(-2), endsOn: pragueDay(5) });
    const lateSignature = await upload(late.link.token);
    const tooLate = await asParent(
      late.link.token,
      'POST',
      '/parent/submissions',
      declaration(lateSignature.id, pragueDay(-3)),
    );
    expect(tooLate.status).toBe(400);
    expect(await tooLate.json()).toMatchObject({ error: { code: 'bad_request' } });

    // In the window the stored date is the server's today, not the client's departure day.
    const open = await setup();
    const signature = await upload(open.link.token);
    const signed = await asParent(
      open.link.token,
      'POST',
      '/parent/submissions',
      declaration(signature.id, open.camp.startsOn),
    );
    expect(signed.status).toBe(201);
    const stored = (await pull(open.medic, open.camp.id)).changes.find(
      (change) => change.entity === 'parent_submission',
    );
    expect(stored).toMatchObject({
      op: 'upsert',
      data: { declarationDate: pragueDay(0), payload: { declarationDate: pragueDay(0) } },
    });
  });

  it('applies the declaration date rule and is idempotent per clientSubmissionId', async () => {
    const { link, camp, medic, leader } = await setup();
    const signature = await upload(link.token);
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
