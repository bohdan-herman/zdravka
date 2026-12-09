import type { Mutation, MutationResult, RejectCode } from '@zdravka/contracts';
import type { AuthContext } from '../auth/session.ts';
import type { Membership } from '../auth/policies.ts';

/** Who a push runs for; the server derives every actor field from this, never from the payload. */
export type PushScope = {
  ctx: AuthContext;
  member: Membership;
  campId: string;
  deviceId: string;
};

export type Results = Map<string, MutationResult>;

export function rejected(mutation: Mutation, code: RejectCode): MutationResult {
  return { mutationId: mutation.mutationId, status: 'rejected', code };
}

export function applied(mutation: Mutation, version: number | null): MutationResult {
  return { mutationId: mutation.mutationId, status: 'applied', version };
}
