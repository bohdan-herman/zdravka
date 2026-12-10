import {
  PARENT_LINK_SCHEME,
  ParentContextResponse,
  ParentDocumentResponse,
  ParentLinkToken,
  ParentSubmissionResponse,
  UploadContentType,
  type ParentDocumentKind,
  type ParentSubmissionRequest,
} from '@zdravka/contracts';
import { z } from 'zod';
import { readError } from '../api-error.ts';

/** Why a parent request failed, in the terms the form shows (B1 states). */
export type ParentFailure =
  'invalid_link' | 'gone' | 'offline' | 'too_early' | 'too_many_documents' | 'rejected' | 'server';

export class ParentApiError extends Error {
  override readonly name = 'ParentApiError';
  constructor(readonly failure: ParentFailure) {
    super(failure);
  }
}

/** The token from the URL fragment `#t=…`; fragments never reach a server log (T-21). */
export function tokenFromHash(hash: string): string | null {
  const value = new URLSearchParams(hash.replace(/^#/, '')).get('t');
  const parsed = ParentLinkToken.safeParse(value);
  return parsed.success ? parsed.data : null;
}

const TOKEN_KEY = 'zdravka:parent-link';

/**
 * L-8: the token leaves the address bar (history, synced history, screen
 * shares) as soon as it is read. It stays in memory and in this tab's
 * `sessionStorage`, so a reload still works; a fresh `#t=` always wins.
 */
export function takeToken(
  location: Pick<Location, 'hash' | 'pathname' | 'search'>,
  history: Pick<History, 'replaceState' | 'state'>,
  storage: Pick<Storage, 'getItem' | 'setItem'> | null,
): string | null {
  const fromHash = tokenFromHash(location.hash);
  const named = new URLSearchParams(location.hash.replace(/^#/, '')).has('t');
  if (location.hash !== '') history.replaceState(history.state, '', `${location.pathname}${location.search}`);
  try {
    if (fromHash) {
      storage?.setItem(TOKEN_KEY, fromHash);
      return fromHash;
    }
    // A broken `#t=` is a broken link, never the previous child's.
    if (named) return null;
    const stored = storage?.getItem(TOKEN_KEY) ?? null;
    return stored === null ? null : tokenFromHash(`t=${stored}`);
  } catch {
    // Storage switched off: the token lives in memory only.
    return fromHash;
  }
}

/** Classified by HTTP status first, then by code (mi-W17). */
export function parentFailureOf(status: number, code: string | null): ParentFailure {
  if (status === 401) return 'invalid_link';
  if (status === 410) return 'gone';
  if (status >= 500) return 'server';
  if (code === 'too_early') return 'too_early';
  if (code === 'too_many_documents') return 'too_many_documents';
  return 'rejected';
}

async function call<S extends z.ZodType>(
  token: string,
  path: string,
  schema: S,
  init: RequestInit = {},
): Promise<z.output<S>> {
  let response: Response;
  try {
    response = await fetch(`/api/v1${path}`, {
      ...init,
      headers: { authorization: `${PARENT_LINK_SCHEME} ${token}`, ...init.headers },
      cache: 'no-store',
    });
  } catch {
    throw new ParentApiError('offline');
  }
  if (!response.ok) {
    const { code } = await readError(response);
    throw new ParentApiError(parentFailureOf(response.status, code));
  }
  const parsed = schema.safeParse(await response.json());
  if (!parsed.success) throw new ParentApiError('server');
  return parsed.data;
}

const json = (body: unknown): RequestInit => ({
  method: 'POST',
  headers: { 'content-type': 'application/json' },
  body: JSON.stringify(body),
});

export const fetchContext = (token: string) => call(token, '/parent/context', ParentContextResponse);

export async function sha256Hex(bytes: ArrayBuffer): Promise<string> {
  const digest = new Uint8Array(await crypto.subtle.digest('SHA-256', bytes));
  return [...digest].map((b) => b.toString(16).padStart(2, '0')).join('');
}

/**
 * What `PUT /files/{id}` answers (`apps/api/src/server/files/files.ts`). The
 * earlier `.pick({ documentId })` was strict and refused the `status` field,
 * so every web upload counted as failed against the real Worker.
 */
const StoredResponse = ParentDocumentResponse.pick({ documentId: true }).extend({
  status: z.literal('stored'),
});

/** Announce, then PUT the bytes (ADR-0007). The id is the client's, so a retry is safe. */
export async function uploadDocument(
  token: string,
  file: { id: string; kind: ParentDocumentKind; blob: Blob },
): Promise<string> {
  const bytes = await file.blob.arrayBuffer();
  const sha256 = await sha256Hex(bytes);
  const contentType = UploadContentType.parse(file.blob.type);
  const announced = await call(
    token,
    '/parent/documents',
    ParentDocumentResponse,
    json({ clientDocumentId: file.id, kind: file.kind, contentType, byteSize: bytes.byteLength, sha256 }),
  );
  await call(token, `/files/${announced.documentId}`, StoredResponse, {
    method: 'PUT',
    headers: { 'content-type': contentType, 'x-content-sha256': sha256 },
    body: bytes,
  });
  return announced.documentId;
}

export const submit = (token: string, request: ParentSubmissionRequest) =>
  call(token, '/parent/submissions', ParentSubmissionResponse, json(request));
