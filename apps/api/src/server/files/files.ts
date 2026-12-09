import { MAX_UPLOAD_BYTES, UploadContentType } from '@zdravka/contracts';
import { ApiError } from '../../http/errors.ts';
import type { AuthContext } from '../auth/session.ts';
import { authorize } from '../auth/policies.ts';
import type { Tx } from '../db/request-context.ts';

/** Magic bytes per allowed type (ADR-0007, T-25): the declared type must match the content. */
const SIGNATURES: Record<UploadContentType, readonly number[]> = {
  'image/jpeg': [0xff, 0xd8, 0xff],
  'image/png': [0x89, 0x50, 0x4e, 0x47, 0x0d, 0x0a, 0x1a, 0x0a],
  'application/pdf': [0x25, 0x50, 0x44, 0x46, 0x2d],
};

export function matchesSignature(type: UploadContentType, bytes: Uint8Array): boolean {
  const signature = SIGNATURES[type];
  return signature.every((byte, index) => bytes[index] === byte);
}

const toHex = (bytes: Uint8Array) => [...bytes].map((b) => b.toString(16).padStart(2, '0')).join('');

export type UploadInput = {
  contentType: string | undefined;
  sha256Header: string | undefined;
  /** The request's Content-Length header, checked before the body is read (L-4). */
  contentLength: string | undefined;
  readBody: () => Promise<ArrayBuffer>;
};

/** Who uploads: the announcing parent link, or a staff member who must hold `documents.write`. */
export type UploadActor = { kind: 'parent'; linkId: string } | { kind: 'staff'; ctx: AuthContext };

const notFound = () => new ApiError(404, 'not_found', 'Document not found');

/**
 * `PUT /files/{id}` (M6.1, used by the parent form from M5): the bytes of an
 * announced document. The caller must see the document under RLS (the
 * uploading link, or a medic of the camp), and staff must also hold
 * `documents.write` there (M-5); anything else is the same 404. The body is
 * read only after the document, its type and its size were checked (L-4).
 * Same id and same hash after `stored` → 200 again; anything else after
 * `stored` → 409.
 */
export async function storeUpload(
  tx: Tx,
  bucket: R2Bucket,
  documentId: string,
  input: UploadInput,
  actor: UploadActor,
): Promise<{ documentId: string; status: 'stored' }> {
  const doc = await tx.childDocument.findUnique({
    where: { id: documentId },
    select: {
      id: true,
      campId: true,
      status: true,
      contentType: true,
      byteSize: true,
      sha256: true,
      objectKey: true,
      deletedAt: true,
    },
  });
  if (!doc || doc.deletedAt !== null) throw notFound();
  if (actor.kind === 'staff') {
    await authorize(tx, actor.ctx, doc.campId, 'documents.write').catch((error: unknown) => {
      throw error instanceof ApiError && error.status === 403 ? notFound() : error;
    });
  }

  const type = UploadContentType.safeParse(input.contentType);
  if (!type.success || type.data !== doc.contentType) {
    throw new ApiError(415, 'unsupported_media_type', 'Unsupported or unexpected content type');
  }
  if (input.contentLength !== undefined && Number(input.contentLength) !== doc.byteSize) {
    throw new ApiError(400, 'bad_request', 'Size does not match the announced document');
  }
  const bytes = new Uint8Array(await input.readBody());
  if (bytes.byteLength === 0 || bytes.byteLength > MAX_UPLOAD_BYTES || bytes.byteLength !== doc.byteSize) {
    throw new ApiError(400, 'bad_request', 'Size does not match the announced document');
  }
  const announced = toHex(doc.sha256);
  if (input.sha256Header !== announced) throw new ApiError(400, 'bad_request', 'Hash header does not match');
  const actual = toHex(new Uint8Array(await crypto.subtle.digest('SHA-256', bytes)));
  if (actual !== announced) throw new ApiError(400, 'bad_request', 'Content does not match its hash');

  if (doc.status === 'stored') return { documentId, status: 'stored' };
  if (doc.status === 'rejected') throw new ApiError(409, 'conflict', 'Document was rejected');
  if (!matchesSignature(type.data, bytes)) {
    throw new ApiError(415, 'unsupported_media_type', 'Content is not the declared type');
  }

  await bucket.put(doc.objectKey, bytes, {
    httpMetadata: { contentType: type.data },
    sha256: actual,
  });
  await tx.childDocument.update({
    where: { id: documentId },
    data: { status: 'stored', storedAt: new Date(), version: { increment: 1 } },
    select: { id: true },
  });
  const uploader =
    actor.kind === 'parent' ? { actorParentLinkId: actor.linkId } : { actorUserId: actor.ctx.userId };
  await tx.auditEvent.create({
    data: { campId: doc.campId, action: 'document_uploaded', ...uploader, targetId: documentId },
    select: { id: true },
  });
  return { documentId, status: 'stored' };
}

const EXTENSION: Record<UploadContentType, string> = {
  'image/jpeg': 'jpg',
  'image/png': 'png',
  'application/pdf': 'pdf',
};

/** Headers of a document download (ADR-0007, T-25): never rendered inline, never cached. */
export function downloadHeaders(
  documentId: string,
  contentType: UploadContentType,
  byteSize: number,
): Headers {
  return new Headers({
    'content-type': contentType,
    'content-length': String(byteSize),
    'content-disposition': `attachment; filename="${documentId}.${EXTENSION[contentType]}"`,
    'cache-control': 'private, no-store',
    'x-content-type-options': 'nosniff',
    'content-security-policy': "default-src 'none'; sandbox",
  });
}

/**
 * `GET /files/{id}` (M6.1, US-18): medics of the camp only (`documents.read`;
 * leaders never, T-06). Every read is audited (T-34).
 */
export async function readDocument(
  tx: Tx,
  ctx: AuthContext,
  bucket: R2Bucket,
  documentId: string,
): Promise<{ body: ReadableStream; headers: Headers }> {
  const doc = await tx.childDocument.findUnique({
    where: { id: documentId },
    select: {
      campId: true,
      status: true,
      contentType: true,
      byteSize: true,
      objectKey: true,
      deletedAt: true,
    },
  });
  if (!doc || doc.deletedAt !== null || doc.status !== 'stored') {
    throw new ApiError(404, 'not_found', 'Document not found');
  }
  await authorize(tx, ctx, doc.campId, 'documents.read');
  const type = UploadContentType.parse(doc.contentType);
  const object = await bucket.get(doc.objectKey);
  if (!object) throw new ApiError(404, 'not_found', 'Document not found');
  await tx.auditEvent.create({
    data: { campId: doc.campId, action: 'document_read', actorUserId: ctx.userId, targetId: documentId },
    select: { id: true },
  });
  return { body: object.body, headers: downloadHeaders(documentId, type, doc.byteSize) };
}
