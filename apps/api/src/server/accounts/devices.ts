import type { RegisterDeviceRequest } from '@zdravka/contracts';
import { ApiError } from '../../http/errors.ts';
import type { AuthContext } from '../auth/session.ts';
import { isUniqueViolation } from '../db/errors.ts';
import type { Tx } from '../db/request-context.ts';

/**
 * `PUT /me/devices/{deviceId}` (M5.6): the caller's installation and its push
 * token. A token moves with a reinstall, so it is first cleared wherever it
 * was; a device id of another account is refused.
 */
export async function registerDevice(
  tx: Tx,
  ctx: AuthContext,
  deviceId: string,
  input: RegisterDeviceRequest,
): Promise<void> {
  if (input.pushToken) await tx.$executeRaw`select app.clear_push_token(${input.pushToken})`;
  const values = { platform: input.platform, appVersion: input.appVersion, pushToken: input.pushToken };
  await tx.device
    .upsert({
      where: { id: deviceId },
      create: { id: deviceId, userId: ctx.userId, ...values },
      update: values,
      select: { id: true },
    })
    .catch((error: unknown) => {
      // Another account's device is invisible under RLS, so the insert collides.
      if (isUniqueViolation(error)) throw new ApiError(409, 'conflict', 'Device id already used');
      throw error;
    });
}
