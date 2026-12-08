import { HealthResponse } from '@zdravka/contracts';
import { z } from 'zod';
import { readSessionToken, saveSessionToken } from './session-store';

const REQUEST_TIMEOUT_MS = 10_000;

/** The parts of Better Auth's responses the app relies on, parsed like any other server value. */
const SignInResponse = z.object({ user: z.object({ id: z.uuid(), isAnonymous: z.literal(true) }) });
const SessionResponse = z.object({ user: z.object({ id: z.uuid() }) }).nullable();

export class ApiRequestError extends Error {
  override readonly name = 'ApiRequestError';
  constructor(readonly status: number) {
    super(`API request failed with status ${status}`);
  }
}

async function request(url: string, init: RequestInit = {}): Promise<Response> {
  const controller = new AbortController();
  const timer = setTimeout(() => controller.abort(), REQUEST_TIMEOUT_MS);
  try {
    const response = await fetch(url, { ...init, signal: controller.signal });
    if (!response.ok) throw new ApiRequestError(response.status);
    return response;
  } finally {
    clearTimeout(timer);
  }
}

export async function fetchHealth(baseUrl: string): Promise<HealthResponse> {
  const response = await request(`${baseUrl}/api/v1/health`);
  return HealthResponse.parse(await response.json());
}

/** Creates an anonymous staff account and keeps its bearer token in SecureStore. */
export async function signInAnonymously(baseUrl: string): Promise<{ userId: string }> {
  const response = await request(`${baseUrl}/api/auth/sign-in/anonymous`, {
    method: 'POST',
    headers: { 'content-type': 'application/json' },
    body: '{}',
  });
  const token = response.headers.get('set-auth-token');
  if (!token) throw new Error('The server did not return a session token.');
  const { user } = SignInResponse.parse(await response.json());
  await saveSessionToken(token);
  return { userId: user.id };
}

/** The signed-in account of this device, or null without a valid session. */
export async function fetchSessionUser(baseUrl: string): Promise<{ userId: string } | null> {
  const token = await readSessionToken();
  if (!token) return null;
  const response = await request(`${baseUrl}/api/auth/get-session`, {
    headers: { authorization: `Bearer ${token}` },
  });
  const session = SessionResponse.parse(await response.json());
  return session ? { userId: session.user.id } : null;
}
