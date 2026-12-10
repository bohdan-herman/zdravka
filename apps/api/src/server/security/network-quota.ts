import { ApiError } from '../../http/errors.ts';
import type { AppPrismaClient } from '../db/client.ts';
import { isQuotaExceeded } from '../db/errors.ts';
import { REQUEST_TX_OPTIONS, type Tx } from '../db/request-context.ts';

/** What one network may do a limited number of times in 24 hours (app.claim_network_quota). */
export type NetworkQuotaKind = 'camp' | 'sign_up';

const REFUSAL: Record<NetworkQuotaKind, string> = {
  camp: 'Too many camps created from this network today',
  sign_up: 'Too many new accounts from this network today',
};

/**
 * Claims one unit of `kind` for the caller's network (security N-2) in the
 * caller's transaction, so a later failure rolls the claim back. The limits
 * live in SQL; a refusal is 429 `quota_exceeded`.
 */
export async function claimNetworkQuota(
  tx: Tx,
  kind: NetworkQuotaKind,
  requester: Uint8Array<ArrayBuffer>,
): Promise<void> {
  try {
    await tx.$executeRaw`select app.claim_network_quota(${kind}, ${requester})`;
  } catch (error) {
    if (isQuotaExceeded(error)) throw new ApiError(429, 'quota_exceeded', REFUSAL[kind]);
    throw error;
  }
}

/**
 * Anonymous sign-up has no actor yet: the claim runs in its own short
 * transaction before Better Auth creates the user, like the web demo.
 */
export function claimSignUp(prisma: AppPrismaClient, requester: Uint8Array<ArrayBuffer>): Promise<void> {
  return prisma.$transaction((tx) => claimNetworkQuota(tx, 'sign_up', requester), REQUEST_TX_OPTIONS);
}
