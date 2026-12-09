import { RegisterDeviceRequest, UpdateProfileRequest, Uuid } from '@zdravka/contracts';
import { z } from 'zod';
import { asMember, staffRouter } from '../http/authenticate.ts';
import { parseJson, parseValue } from '../http/parse.ts';
import { registerDevice } from '../server/accounts/devices.ts';
import { updateProfile } from '../server/accounts/profile.ts';

const DeviceParams = z.object({ deviceId: Uuid });

export const meRoutes = staffRouter()
  .put('/profile', async (c) => {
    const input = await parseJson(c, UpdateProfileRequest);
    return c.json(await asMember(c, (tx) => updateProfile(tx, c.get('auth'), input)));
  })
  .put('/devices/:deviceId', async (c) => {
    const { deviceId } = parseValue(DeviceParams, c.req.param());
    const input = await parseJson(c, RegisterDeviceRequest);
    await asMember(c, (tx) => registerDevice(tx, c.get('auth'), deviceId, input));
    return c.body(null, 204);
  });
