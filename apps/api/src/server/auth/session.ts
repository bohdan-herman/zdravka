import type { Auth } from './auth.ts';

/** Who is calling, after the session was verified on the server. */
export type AuthContext = { userId: string };

/**
 * Resolves `Authorization: Bearer <signed token>` through Better Auth: the
 * signature is checked, the session row must exist and be unexpired, and the
 * sliding expiry is extended at most once a day (ADR-0006). No cookie cache,
 * so a revoked session fails on the next request.
 */
export async function resolveAuthContext(auth: Auth, headers: Headers): Promise<AuthContext | null> {
  const session = await auth.api.getSession({ headers });
  return session ? { userId: session.user.id } : null;
}
