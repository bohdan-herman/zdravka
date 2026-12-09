import type { ProfileDto, UpdateProfileRequest } from '@zdravka/contracts';
import type { AuthContext } from '../auth/session.ts';
import type { Tx } from '../db/request-context.ts';

/** `PUT /me/profile`: the display name; a trigger copies it to the memberships. */
export async function updateProfile(
  tx: Tx,
  ctx: AuthContext,
  input: UpdateProfileRequest,
): Promise<ProfileDto> {
  const profile = await tx.profile.update({
    where: { id: ctx.userId },
    data: { displayName: input.displayName },
    select: { id: true, displayName: true },
  });
  return profile;
}
