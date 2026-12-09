import {
  ApiErrorBody,
  PARENT_LINK_SCHEME,
  ParentContextResponse,
  ParentDocumentResponse,
  ParentLinkToken,
  ParentSubmissionResponse,
  UploadContentType,
  type ParentDocumentKind,
  type ParentSubmissionRequest,
} from '@zdravka/contracts';
import type { z } from 'zod';

/** Why a parent request failed, in the terms the form shows (B1 states). */
export type ParentFailure = 'invalid_link' | 'gone' | 'offline' | 'too_early' | 'rejected' | 'server';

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
    const body = ApiErrorBody.safeParse(await response.json().catch(() => null));
    const code = body.success ? body.data.error.code : null;
    if (response.status === 401) throw new ParentApiError('invalid_link');
    if (response.status === 410) throw new ParentApiError('gone');
    if (code === 'too_early') throw new ParentApiError('too_early');
    throw new ParentApiError(response.status >= 500 ? 'server' : 'rejected');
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
  await call(token, `/files/${announced.documentId}`, ParentDocumentResponse.pick({ documentId: true }), {
    method: 'PUT',
    headers: { 'content-type': contentType, 'x-content-sha256': sha256 },
    body: bytes,
  });
  return announced.documentId;
}

export const submit = (token: string, request: ParentSubmissionRequest) =>
  call(token, '/parent/submissions', ParentSubmissionResponse, json(request));
