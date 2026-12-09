import { z } from 'zod';
import { Instant, IsoDate, isKnownTimeZone, personText, TimeZone, Uuid } from './common.ts';

export const MemberRole = z.enum(['medic', 'leader']);
export type MemberRole = z.infer<typeof MemberRole>;

/** Camps last at most 60 days (CHECK camps_dates_ck). */
export const MAX_CAMP_DAYS = 60;

function daysBetween(from: string, to: string): number {
  return (Date.parse(`${to}T00:00:00Z`) - Date.parse(`${from}T00:00:00Z`)) / 86_400_000;
}

/** `PUT /api/v1/me/profile` */
export const UpdateProfileRequest = z.object({ displayName: personText(1, 60) }).strict();
export type UpdateProfileRequest = z.infer<typeof UpdateProfileRequest>;

export const ProfileDto = z.object({ id: Uuid, displayName: z.string() }).strict();
export type ProfileDto = z.infer<typeof ProfileDto>;

/**
 * `POST /api/v1/camps` (US-01). The id is generated on the device (UUIDv7), so
 * a retried request cannot create a second camp. `demo` is set by Expo Go,
 * which may hold only demo camps (ADR-0012 § 1a).
 */
export const CreateCampRequest = z
  .object({
    id: Uuid,
    name: personText(2, 80),
    startsOn: IsoDate,
    endsOn: IsoDate,
    // Only on input: a known zone is checked where a camp is created, not on every DTO.
    timezone: TimeZone.refine(isKnownTimeZone, 'unknown time zone').default('Europe/Prague'),
    demo: z.boolean().default(false),
  })
  .strict()
  .refine((camp) => camp.endsOn >= camp.startsOn, { path: ['endsOn'], message: 'ends before it starts' })
  .refine((camp) => daysBetween(camp.startsOn, camp.endsOn) <= MAX_CAMP_DAYS, {
    path: ['endsOn'],
    message: `a camp lasts at most ${MAX_CAMP_DAYS} days`,
  });
export type CreateCampRequest = z.input<typeof CreateCampRequest>;

export const CampDto = z
  .object({
    id: Uuid,
    name: z.string(),
    startsOn: IsoDate,
    endsOn: IsoDate,
    timezone: TimeZone,
    isDemo: z.boolean(),
    demoExpiresAt: Instant.nullable(),
    closedAt: Instant.nullable(),
    reportsPublishedAt: Instant.nullable(),
    version: z.number().int(),
    role: MemberRole,
  })
  .strict();
export type CampDto = z.infer<typeof CampDto>;

export const CampListResponse = z.object({ camps: z.array(CampDto) }).strict();
export type CampListResponse = z.infer<typeof CampListResponse>;

export const MemberDto = z
  .object({
    id: Uuid,
    userId: Uuid,
    displayName: z.string(),
    role: MemberRole,
    joinedAt: Instant,
    isMe: z.boolean(),
  })
  .strict();
export type MemberDto = z.infer<typeof MemberDto>;

export const MemberListResponse = z.object({ members: z.array(MemberDto) }).strict();
export type MemberListResponse = z.infer<typeof MemberListResponse>;

/** `PATCH /api/v1/camps/{campId}/members/{memberId}` — change the role or revoke (US-02). */
export const UpdateMemberRequest = z.union([
  z.object({ role: MemberRole }).strict(),
  z.object({ revoked: z.literal(true) }).strict(),
]);
export type UpdateMemberRequest = z.infer<typeof UpdateMemberRequest>;

/** Invite tokens are 256 random bits as base64url without padding: 43 characters. */
export const InviteToken = z.string().regex(/^[A-Za-z0-9_-]{43}$/);

/** `POST /api/v1/camps/{campId}/invites` */
export const CreateInviteRequest = z.object({ role: MemberRole }).strict();
export type CreateInviteRequest = z.infer<typeof CreateInviteRequest>;

export const InviteDto = z
  .object({ id: Uuid, token: InviteToken, role: MemberRole, expiresAt: Instant })
  .strict();
export type InviteDto = z.infer<typeof InviteDto>;

/**
 * What the QR code carries. A versioned prefix keeps it from being confused
 * with any other QR code the camera sees; the app only reads it in-app
 * (no URL scheme, T-07).
 */
export const INVITE_QR_PREFIX = 'zdravka-invite:v1:';

export function inviteQrPayload(token: string): string {
  return `${INVITE_QR_PREFIX}${token}`;
}

/** The token from a scanned QR payload, or null for anything else. */
export function parseInviteQr(payload: string): string | null {
  if (!payload.startsWith(INVITE_QR_PREFIX)) return null;
  const parsed = InviteToken.safeParse(payload.slice(INVITE_QR_PREFIX.length));
  return parsed.success ? parsed.data : null;
}

/** `POST /api/v1/invites/redeem` */
export const RedeemInviteRequest = z
  .object({ token: InviteToken, demoOnly: z.boolean().default(false) })
  .strict();
export type RedeemInviteRequest = z.input<typeof RedeemInviteRequest>;

export const RedeemInviteResponse = z.object({ camp: CampDto }).strict();
export type RedeemInviteResponse = z.infer<typeof RedeemInviteResponse>;
