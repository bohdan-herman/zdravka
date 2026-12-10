import { ApiErrorBody, HealthResponse } from '@zdravka/contracts';
import { z } from 'zod';
import { readApiBaseUrl } from './config';
import { readSessionToken, saveSessionToken } from './session-store';

const REQUEST_TIMEOUT_MS = 15_000;

/** The parts of Better Auth's responses the app relies on, parsed like any other server value. */
const SignInResponse = z.object({ user: z.object({ id: z.uuid(), isAnonymous: z.literal(true) }) });
const SessionResponse = z.object({ user: z.object({ id: z.uuid() }) }).nullable();
const BetterAuthError = z.object({ code: z.string().optional() });

/**
 * The server answered with an error status. `code` is the stable error code
 * when there is one: an `ApiErrorCode` from our routes, or a Better Auth code
 * such as `LAST_MEDIC`.
 */
export class ApiRequestError extends Error {
  override readonly name = 'ApiRequestError';
  constructor(
    readonly status: number,
    readonly code: string | null = null,
  ) {
    super(`API request failed with status ${status}`);
  }
}

/** The server refused a new account from this network today (security N-2). */
export class SignUpQuotaError extends Error {
  override readonly name = 'SignUpQuotaError';
  constructor() {
    super('Too many new accounts from this network today.');
  }
}

/** No answer at all: offline, DNS, TLS or timeout. The caller keeps the user's input. */
export class NetworkError extends Error {
  override readonly name = 'NetworkError';
  constructor() {
    super('The server could not be reached.');
  }
}

type RequestOptions = {
  method?: 'GET' | 'POST' | 'PUT' | 'PATCH' | 'DELETE';
  body?: unknown;
  /** Bytes instead of JSON (document uploads), with their own headers. */
  raw?: { bytes: Uint8Array<ArrayBuffer>; headers: Record<string, string> };
  /** File transfers get longer than the JSON timeout. */
  timeoutMs?: number;
  /** Sends the stored bearer token (default). */
  auth?: boolean;
  /** A token the caller already read, so SecureStore is read once per call. */
  token?: string;
  baseUrl?: string;
};

async function errorCode(response: Response): Promise<string | null> {
  try {
    const json: unknown = await response.json();
    const ours = ApiErrorBody.safeParse(json);
    if (ours.success) return ours.data.error.code;
    return BetterAuthError.safeParse(json).data?.code ?? null;
  } catch {
    return null;
  }
}

export async function request(path: string, options: RequestOptions = {}): Promise<Response> {
  const baseUrl = options.baseUrl ?? readApiBaseUrl();
  const headers: Record<string, string> = {};
  if (options.body !== undefined) headers['content-type'] = 'application/json';
  if (options.raw) Object.assign(headers, options.raw.headers);
  if (options.auth !== false) {
    const token = options.token ?? (await readSessionToken());
    if (token) headers.authorization = `Bearer ${token}`;
  }
  const controller = new AbortController();
  const timer = setTimeout(() => controller.abort(), options.timeoutMs ?? REQUEST_TIMEOUT_MS);
  let response: Response;
  try {
    response = await fetch(`${baseUrl}${path}`, {
      method: options.method ?? 'GET',
      headers,
      signal: controller.signal,
      ...(options.raw
        ? { body: options.raw.bytes }
        : options.body === undefined
          ? {}
          : { body: JSON.stringify(options.body) }),
    });
  } catch {
    throw new NetworkError();
  } finally {
    clearTimeout(timer);
  }
  if (!response.ok) throw new ApiRequestError(response.status, await errorCode(response));
  return response;
}

/** A JSON request whose answer is parsed with the shared contract (never trusted as is). */
export async function requestJson<S extends z.ZodType>(
  path: string,
  schema: S,
  options: RequestOptions = {},
): Promise<z.output<S>> {
  const response = await request(path, options);
  return schema.parse(await response.json());
}

export function fetchHealth(baseUrl?: string): Promise<HealthResponse> {
  return requestJson('/api/v1/health', HealthResponse, { auth: false, ...(baseUrl ? { baseUrl } : {}) });
}

/** Creates an anonymous staff account and keeps its bearer token in SecureStore. */
export async function signInAnonymously(): Promise<{ userId: string }> {
  const response = await request('/api/auth/sign-in/anonymous', {
    method: 'POST',
    body: {},
    auth: false,
  }).catch((error: unknown) => {
    throw error instanceof ApiRequestError && error.code === 'quota_exceeded'
      ? new SignUpQuotaError()
      : error;
  });
  const token = response.headers.get('set-auth-token');
  if (!token) throw new Error('The server did not return a session token.');
  const { user } = SignInResponse.parse(await response.json());
  await saveSessionToken(token);
  return { userId: user.id };
}

/** The signed-in account of this device, or null without a valid session. */
export async function fetchSessionUser(): Promise<{ userId: string } | null> {
  const token = await readSessionToken();
  if (!token) return null;
  const session = await requestJson('/api/auth/get-session', SessionResponse, { token });
  return session ? { userId: session.user.id } : null;
}
