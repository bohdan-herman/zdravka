import type { StaffDocumentKind, UploadContentType } from '@zdravka/contracts';
import { CryptoDigestAlgorithm, digest } from 'expo-crypto';
import { and, eq, inArray } from 'drizzle-orm';
import { ApiRequestError, request } from '../../api/client';
import { staffApi } from '../../api/staff';
import { newId } from '../../lib/ids';
import type { LocalDb } from '../../local-db/open-database';
import { childDocuments, documentBlobs } from '../../local-db/schema';
import { toHex } from './bytes';
import { mayPrefetch, prefetchPlan } from './prefetch';

/**
 * A photo taken on this device (M6.2): metadata and bytes in one SQLite
 * transaction, inside the encrypted DB; it uploads when the device is online.
 */
export async function saveCapturedDocument(
  db: LocalDb,
  input: {
    campId: string;
    childId: string;
    kind: StaffDocumentKind;
    bytes: Uint8Array<ArrayBuffer>;
    contentType: UploadContentType;
  },
): Promise<string> {
  const id = newId();
  const sha256 = toHex(new Uint8Array(await digest(CryptoDigestAlgorithm.SHA256, input.bytes)));
  const now = new Date().toISOString();
  db.transaction((tx) => {
    tx.insert(childDocuments)
      .values({
        id,
        campId: input.campId,
        childId: input.childId,
        kind: input.kind,
        status: 'pending_upload',
        contentType: input.contentType,
        byteSize: input.bytes.byteLength,
        sha256,
        fromParent: false,
        sourceSubmissionId: null,
        storedAt: null,
        deletedAt: null,
        createdAt: now,
        version: 0,
      })
      .run();
    tx.insert(documentBlobs)
      .values({
        id,
        campId: input.campId,
        bytes: input.bytes,
        byteSize: input.bytes.byteLength,
        savedAt: now,
      })
      .run();
  });
  return id;
}

/** What to do with a pending photo whose upload failed. */
export type UploadFailure = 'stop' | 'rejected' | 'over_limit';

/**
 * A network error or a server/auth/rate-limit problem stops the run (retried
 * after the next sync); any other 4xx is final. The camp's document limit
 * (security review M-1) gets its own status so the card can say why.
 */
export function classifyUploadFailure(error: unknown): UploadFailure {
  if (!(error instanceof ApiRequestError)) return 'stop';
  if (error.code === 'too_many_documents') return 'over_limit';
  if (error.status >= 400 && error.status < 500 && error.status !== 401 && error.status !== 429) {
    return 'rejected';
  }
  return 'stop';
}

/**
 * Uploads this device's pending photos: announce, then PUT the bytes. Stops
 * at the first network error (retried after the next sync); a document the
 * server refuses is marked `rejected` so it never loops.
 */
export async function uploadPendingDocuments(db: LocalDb, campId: string): Promise<number> {
  const pending = db
    .select({
      id: childDocuments.id,
      childId: childDocuments.childId,
      kind: childDocuments.kind,
      contentType: childDocuments.contentType,
      byteSize: childDocuments.byteSize,
      sha256: childDocuments.sha256,
      bytes: documentBlobs.bytes,
    })
    .from(childDocuments)
    .innerJoin(documentBlobs, eq(documentBlobs.id, childDocuments.id))
    .where(and(eq(childDocuments.campId, campId), eq(childDocuments.status, 'pending_upload')))
    .all();
  let uploaded = 0;
  for (const doc of pending) {
    try {
      await staffApi.announceDocument(campId, {
        id: doc.id,
        childId: doc.childId,
        kind: doc.kind as StaffDocumentKind,
        contentType: doc.contentType as UploadContentType,
        byteSize: doc.byteSize,
        sha256: doc.sha256,
      });
      await request(`/api/v1/files/${doc.id}`, {
        method: 'PUT',
        timeoutMs: 60_000,
        raw: {
          bytes: new Uint8Array(doc.bytes),
          headers: { 'content-type': doc.contentType, 'x-content-sha256': doc.sha256 },
        },
      });
      db.update(childDocuments).set({ status: 'stored' }).where(eq(childDocuments.id, doc.id)).run();
      uploaded += 1;
    } catch (error) {
      const failure = classifyUploadFailure(error);
      if (failure === 'stop') break;
      db.update(childDocuments).set({ status: failure }).where(eq(childDocuments.id, doc.id)).run();
    }
  }
  return uploaded;
}

/** The downloaded bytes do not match the document's synced SHA-256 (T-25); nothing was stored. */
export class DocumentIntegrityError extends Error {
  override readonly name = 'DocumentIntegrityError';
  constructor() {
    super('Downloaded document does not match its SHA-256.');
  }
}

/** Whether `bytes` hash to the hex SHA-256 the server recorded for the document. */
export async function matchesSha256(bytes: Uint8Array<ArrayBuffer>, expectedHex: string): Promise<boolean> {
  const actual = toHex(new Uint8Array(await digest(CryptoDigestAlgorithm.SHA256, bytes)));
  return actual === expectedHex.toLowerCase();
}

/**
 * Downloads one stored document into the encrypted DB (viewer and prefetch).
 * The bytes are checked against the synced `child_documents.sha256` first; a
 * mismatch (or an unknown document) stores nothing (security review L-13).
 */
export async function downloadDocument(db: LocalDb, campId: string, documentId: string): Promise<Uint8Array> {
  const expected = db
    .select({ sha256: childDocuments.sha256 })
    .from(childDocuments)
    .where(and(eq(childDocuments.campId, campId), eq(childDocuments.id, documentId)))
    .get();
  if (!expected) throw new DocumentIntegrityError();
  const response = await request(`/api/v1/files/${documentId}`, { timeoutMs: 60_000 });
  const bytes = new Uint8Array(await response.arrayBuffer());
  if (!(await matchesSha256(bytes, expected.sha256))) throw new DocumentIntegrityError();
  db.insert(documentBlobs)
    .values({ id: documentId, campId, bytes, byteSize: bytes.byteLength, savedAt: new Date().toISOString() })
    .onConflictDoNothing()
    .run();
  return bytes;
}

/** M6.3: after a sync, keep the camp's documents on a medic device (Wi-Fi, or when asked). */
export async function prefetchDocuments(
  db: LocalDb,
  campId: string,
  input: { role: string; wifi: boolean; requested: boolean },
): Promise<number> {
  if (!mayPrefetch(input)) return 0;
  const documents = db
    .select({
      id: childDocuments.id,
      status: childDocuments.status,
      deletedAt: childDocuments.deletedAt,
      byteSize: childDocuments.byteSize,
      createdAt: childDocuments.createdAt,
    })
    .from(childDocuments)
    .where(eq(childDocuments.campId, campId))
    .all();
  const local = new Map(
    db
      .select({ id: documentBlobs.id, byteSize: documentBlobs.byteSize })
      .from(documentBlobs)
      .where(eq(documentBlobs.campId, campId))
      .all()
      .map((row) => [row.id, row.byteSize] as const),
  );
  let fetched = 0;
  for (const id of prefetchPlan(documents, local)) {
    try {
      await downloadDocument(db, campId, id);
      fetched += 1;
    } catch {
      break; // the next sync tries again
    }
  }
  return fetched;
}

/** The storage counter (*Dokumenty v telefonu: 42 MB*). */
export function storedBytes(db: LocalDb, campId: string): number {
  return db
    .select({ byteSize: documentBlobs.byteSize })
    .from(documentBlobs)
    .where(eq(documentBlobs.campId, campId))
    .all()
    .reduce((sum, row) => sum + row.byteSize, 0);
}

/** Removes downloaded copies (not pending photos) — *Smazat stažené dokumenty*. */
export function clearDownloadedDocuments(db: LocalDb, campId: string): void {
  const pending = db
    .select({ id: childDocuments.id })
    .from(childDocuments)
    .where(and(eq(childDocuments.campId, campId), eq(childDocuments.status, 'pending_upload')))
    .all()
    .map((row) => row.id);
  const stored = db
    .select({ id: documentBlobs.id })
    .from(documentBlobs)
    .where(eq(documentBlobs.campId, campId))
    .all()
    .map((row) => row.id)
    .filter((id) => !pending.includes(id));
  if (stored.length > 0) db.delete(documentBlobs).where(inArray(documentBlobs.id, stored)).run();
}
