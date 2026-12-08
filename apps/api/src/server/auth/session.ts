import type { Actor } from '../db/request-context.ts';
import type { Auth } from './auth.ts';

/** Resolves the bearer session of a staff device to an actor, or null when signed out. */
export async function getMemberActor(
  auth: Auth,
  headers: Headers,
): Promise<Extract<Actor, { kind: 'member' }> | null> {
  const result = await auth.api.getSession({ headers });
  return result ? { kind: 'member', userId: result.user.id } : null;
}
