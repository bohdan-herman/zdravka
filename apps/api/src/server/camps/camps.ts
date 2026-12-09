import type { CampDto, CreateCampRequest, MemberRole } from '@zdravka/contracts';
import { addDays, purgeAfter } from '@zdravka/domain';
import type { z } from 'zod';
import { ApiError } from '../../http/errors.ts';
import { authorize } from '../auth/policies.ts';
import type { AuthContext } from '../auth/session.ts';
import { isQuotaExceeded, isUniqueViolation } from '../db/errors.ts';
import type { Tx } from '../db/request-context.ts';
import { claimNetworkQuota } from '../security/network-quota.ts';
import { toInstant, toIsoDate } from '../shared/dates.ts';

export const CAMP_SELECT = {
  id: true,
  name: true,
  startsOn: true,
  endsOn: true,
  timezone: true,
  isDemo: true,
  demoExpiresAt: true,
  closedAt: true,
  reportsPublishedAt: true,
  version: true,
} as const;

type CampRow = {
  id: string;
  name: string;
  startsOn: Date;
  endsOn: Date;
  timezone: string;
  isDemo: boolean;
  demoExpiresAt: Date | null;
  closedAt: Date | null;
  reportsPublishedAt: Date | null;
  version: number;
};

export function toCampDto(camp: CampRow, role: MemberRole): CampDto {
  return {
    id: camp.id,
    name: camp.name,
    startsOn: toIsoDate(camp.startsOn),
    endsOn: toIsoDate(camp.endsOn),
    timezone: camp.timezone,
    isDemo: camp.isDemo,
    demoExpiresAt: toInstant(camp.demoExpiresAt),
    closedAt: toInstant(camp.closedAt),
    reportsPublishedAt: toInstant(camp.reportsPublishedAt),
    version: camp.version,
    role,
  };
}

/**
 * US-01: any signed-in device creates a camp and becomes its medic. The id
 * comes from the device, so a retry after a lost response returns the camp
 * instead of failing; an id that belongs to someone else's camp is a 409.
 * New camps count against the user's and the network's daily quota (M-2, N-2).
 */
export async function createCamp(
  tx: Tx,
  ctx: AuthContext,
  input: z.output<typeof CreateCampRequest>,
  requester: Uint8Array<ArrayBuffer>,
  now = new Date(),
): Promise<CampDto> {
  const mine = await tx.campMember.findUnique({
    where: { campId_userId: { campId: input.id, userId: ctx.userId } },
    select: { role: true, revokedAt: true, camp: { select: CAMP_SELECT } },
  });
  if (mine?.revokedAt === null) return toCampDto(mine.camp, mine.role);
  // L-6: a camp far in the past or future would never be purged on time (retention).
  const today = now.toISOString().slice(0, 10);
  if (input.startsOn < addDays(today, -366) || input.startsOn > addDays(today, 2 * 366)) {
    throw new ApiError(400, 'bad_request', 'A camp starts within a year back and two years ahead');
  }

  // N-2: a network creates a bounded number of camps a day, whatever its accounts.
  await claimNetworkQuota(tx, 'camp', requester);
  try {
    await tx.$queryRaw`
      select app.create_camp(${input.id}::uuid, ${input.name}, ${input.startsOn}::date, ${input.endsOn}::date,
                             ${input.timezone}, ${purgeAfter(input.endsOn)}::date, ${input.demo})`;
  } catch (error) {
    if (isUniqueViolation(error)) throw new ApiError(409, 'conflict', 'Camp id already taken');
    if (isQuotaExceeded(error)) throw new ApiError(429, 'quota_exceeded', 'Too many camps created today');
    throw error;
  }
  return getCamp(tx, ctx, input.id);
}

/** Camps the caller is an active member of, newest first. */
export async function listCamps(tx: Tx, ctx: AuthContext): Promise<CampDto[]> {
  const memberships = await tx.campMember.findMany({
    where: { userId: ctx.userId, revokedAt: null },
    select: { role: true, camp: { select: CAMP_SELECT } },
    orderBy: { camp: { startsOn: 'desc' } },
  });
  return memberships.map((m) => toCampDto(m.camp, m.role));
}

export async function getCamp(tx: Tx, ctx: AuthContext, campId: string): Promise<CampDto> {
  const membership = await authorize(tx, ctx, campId, 'camp.read');
  const camp = await tx.camp.findUniqueOrThrow({ where: { id: campId }, select: CAMP_SELECT });
  return toCampDto(camp, membership.role);
}
