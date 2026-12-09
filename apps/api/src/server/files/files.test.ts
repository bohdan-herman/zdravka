import { describe, expect, it, vi } from 'vitest';
import type { Tx } from '../db/request-context.ts';
import {
  matchesSignature,
  storeUpload,
  type RunAsCaller,
  type UploadActor,
  type UploadInput,
} from './files.ts';

describe('upload magic bytes (T-25)', () => {
  it('accepts only content that matches the declared type', () => {
    const jpeg = new Uint8Array([0xff, 0xd8, 0xff, 0xe0, 0x00]);
    const pdf = new TextEncoder().encode('%PDF-1.7');
    const html = new TextEncoder().encode('<html><script>');
    expect(matchesSignature('image/jpeg', jpeg)).toBe(true);
    expect(matchesSignature('application/pdf', pdf)).toBe(true);
    expect(matchesSignature('image/png', jpeg)).toBe(false);
    expect(matchesSignature('image/jpeg', html)).toBe(false);
    expect(matchesSignature('application/pdf', new Uint8Array([0x25]))).toBe(false);
  });
});

const DOC_ID = '01970000-0000-7000-8000-0000000000d1';
const CAMP_ID = '01970000-0000-7000-8000-0000000000c1';
const PDF = new TextEncoder().encode('%PDF-1.7 fictional');

async function sha256Hex(bytes: Uint8Array<ArrayBuffer>): Promise<string> {
  const digest = new Uint8Array(await crypto.subtle.digest('SHA-256', bytes));
  return [...digest].map((b) => b.toString(16).padStart(2, '0')).join('');
}

/**
 * A stand-in for the request transaction with just the calls `storeUpload`
 * makes; `events` records their order against the body read and the R2 put.
 */
async function stubCaller(role: 'medic' | 'leader' | null, actorKind: 'staff' | 'parent' = 'staff') {
  const events: string[] = [];
  const tx = {
    childDocument: {
      findUnique: () => {
        events.push('tx:findDocument');
        return Promise.resolve({
          campId: CAMP_ID,
          status: 'pending_upload',
          contentType: 'application/pdf',
          byteSize: PDF.byteLength,
          sha256: new Uint8Array(Buffer.from(hash, 'hex')),
          objectKey: `camps/${CAMP_ID}/documents/${DOC_ID}.pdf`,
          deletedAt: null,
        });
      },
      updateMany: () => {
        events.push('tx:markStored');
        return Promise.resolve({ count: 1 });
      },
    },
    campMember: {
      findUnique: () => {
        events.push('tx:findMembership');
        return Promise.resolve(
          role === null
            ? null
            : { id: 'm', campId: CAMP_ID, role, displayName: 'M', syncEpoch: 0, revokedAt: null },
        );
      },
    },
    auditEvent: {
      create: (args: { data: Record<string, unknown> }) => {
        events.push(`tx:audit:${JSON.stringify(args.data)}`);
        return Promise.resolve({ id: 'a' });
      },
    },
  };
  const hash = await sha256Hex(PDF);
  const actor: UploadActor =
    actorKind === 'staff' ? { kind: 'staff', ctx: { userId: 'u-1' } } : { kind: 'parent', linkId: 'l-1' };
  const runAsCaller: RunAsCaller = async (fn) => {
    events.push('begin');
    // The stub has only the members storeUpload touches; the real Tx is a Prisma client.
    const result = await fn(tx as unknown as Tx, actor);
    events.push('commit');
    return result;
  };
  const bucket = {
    put: vi.fn(() => {
      events.push('r2:put');
      // storeUpload ignores the stored object's metadata.
      return Promise.resolve({} as R2Object);
    }),
  };
  const input: UploadInput = {
    contentType: 'application/pdf',
    sha256Header: hash,
    contentLength: String(PDF.byteLength),
    readBody: vi.fn(() => {
      events.push('readBody');
      return Promise.resolve(PDF.slice().buffer);
    }),
  };
  return { events, runAsCaller, bucket, input };
}

describe('storeUpload (M-5, N-1)', () => {
  it('refuses a staff member without documents.write before reading the body', async () => {
    const { runAsCaller, bucket, input, events } = await stubCaller('leader');

    await expect(storeUpload(runAsCaller, bucket, DOC_ID, input)).rejects.toMatchObject({
      status: 404,
      code: 'not_found',
    });
    expect(events).toContain('tx:findMembership');
    expect(input.readBody).not.toHaveBeenCalled();
    expect(bucket.put).not.toHaveBeenCalled();
  });

  it('refuses a caller with no membership the same way', async () => {
    const { runAsCaller, bucket, input } = await stubCaller(null);

    await expect(storeUpload(runAsCaller, bucket, DOC_ID, input)).rejects.toMatchObject({ status: 404 });
    expect(input.readBody).not.toHaveBeenCalled();
  });

  it('reads the body and writes to R2 between two transactions, never inside one', async () => {
    const { runAsCaller, bucket, input, events } = await stubCaller('medic');

    await expect(storeUpload(runAsCaller, bucket, DOC_ID, input)).resolves.toEqual({
      documentId: DOC_ID,
      status: 'stored',
    });
    const outside = events.slice(events.indexOf('commit') + 1, events.lastIndexOf('begin'));
    expect(outside).toEqual(['readBody', 'r2:put']);
    expect(events.filter((e) => e === 'begin')).toHaveLength(2);
    expect(events.at(-2)).toBe(
      'tx:audit:{"campId":"' +
        CAMP_ID +
        '","action":"document_uploaded","actorUserId":"u-1","targetId":"' +
        DOC_ID +
        '"}',
    );
  });

  it('credits a parent upload to the link', async () => {
    const { runAsCaller, bucket, input, events } = await stubCaller(null, 'parent');

    await storeUpload(runAsCaller, bucket, DOC_ID, input);
    expect(events).not.toContain('tx:findMembership');
    expect(events.find((e) => e.startsWith('tx:audit'))).toContain('"actorParentLinkId":"l-1"');
  });

  it('checks the Content-Length before reading a byte', async () => {
    const { runAsCaller, bucket, input } = await stubCaller('medic');

    await expect(
      storeUpload(runAsCaller, bucket, DOC_ID, { ...input, contentLength: '999999' }),
    ).rejects.toMatchObject({ status: 400 });
    expect(input.readBody).not.toHaveBeenCalled();
  });
});
