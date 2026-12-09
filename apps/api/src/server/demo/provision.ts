import type { CampDto } from '@zdravka/contracts';
import { ApiError } from '../../http/errors.ts';
import { isQuotaExceeded } from '../db/errors.ts';
import type { AuthContext } from '../auth/session.ts';
import { getCamp } from '../camps/camps.ts';
import type { AppPrismaClient } from '../db/client.ts';
import { REQUEST_TX_OPTIONS, type Tx } from '../db/request-context.ts';
import { parentLinkUrl } from '../parents/links.ts';
import { newCapabilityToken, sha256 } from '../security/tokens.ts';
import { APP_DEMO_TTL_MS, WEB_DEMO_TTL_MS, buildDemo, newServerId, type DemoPayload } from './payload.ts';

const hex = (bytes: Uint8Array) => Array.from(bytes, (b) => b.toString(16).padStart(2, '0')).join('');

/**
 * The database sets the expiry from its own clock: `now() + ttl`. The
 * quotas are claimed first (the user's, if any, and always the network's
 * `requester` hash), then the global daily cap applies (M-2, N-2, T-42).
 */
async function provision(
  tx: Tx,
  demo: DemoPayload,
  link: string | null,
  ttlMs: number,
  dailyCap: number,
  requester: Uint8Array<ArrayBuffer>,
) {
  try {
    await tx.$executeRaw`select app.claim_demo_quota(${requester})`;
  } catch (error) {
    if (isQuotaExceeded(error)) throw new ApiError(429, 'quota_exceeded', 'Too many demo camps today');
    throw error;
  }
  const rows = await tx.$queryRaw<{ outcome: string }[]>`
    select app.provision_demo_camp(${demo.camp}::jsonb, ${demo.children}::jsonb, ${demo.plans}::jsonb,
                                   ${demo.doses}::jsonb, ${demo.entries}::jsonb, ${link}::jsonb,
                                   ${ttlMs}::bigint * interval '1 millisecond', ${dailyCap}::int) as outcome`;
  if (rows[0]?.outcome !== 'created') {
    throw new ApiError(429, 'demo_cap_reached', 'Too many demo camps today');
  }
}

/**
 * US-23 *Vyzkoušet demo*: a private copy of the fictional camp on day 6 with
 * the caller as its medic. Runs inside the caller's request transaction.
 */
export async function provisionAppDemo(
  tx: Tx,
  ctx: AuthContext,
  dailyCap: number,
  requester: Uint8Array<ArrayBuffer>,
  now = new Date(),
): Promise<CampDto> {
  const demo = buildDemo(now, 6);
  await provision(tx, demo, null, APP_DEMO_TTL_MS, dailyCap, requester);
  return getCamp(tx, ctx, demo.campId);
}

/**
 * US-24 web-only demo: a camp that starts tomorrow (so the declaration can be
 * signed), no member, one parent link for the first child; gone after 24 h.
 * There is no actor: only the SECURITY DEFINER function touches the data.
 */
export async function provisionWebDemo(
  prisma: AppPrismaClient,
  dailyCap: number,
  baseUrl: string,
  requester: Uint8Array<ArrayBuffer>,
  now = new Date(),
): Promise<{ url: string }> {
  const demo = buildDemo(now, 0);
  const token = newCapabilityToken();
  const link = JSON.stringify({
    id: newServerId(),
    child_id: demo.firstChildId,
    token_hash: hex(await sha256(token)),
  });
  await prisma.$transaction(
    (tx) => provision(tx, demo, link, WEB_DEMO_TTL_MS, dailyCap, requester),
    REQUEST_TX_OPTIONS,
  );
  return { url: parentLinkUrl(baseUrl, token) };
}
