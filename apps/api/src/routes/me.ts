import { UpdateProfileRequest } from '@zdravka/contracts';
import { asMember, staffRouter } from '../http/authenticate.ts';
import { parseJson } from '../http/parse.ts';
import { updateProfile } from '../server/accounts/profile.ts';

export const meRoutes = staffRouter().put('/profile', async (c) => {
  const input = await parseJson(c, UpdateProfileRequest);
  return c.json(await asMember(c, (tx) => updateProfile(tx, c.get('auth'), input)));
});
