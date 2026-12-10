import { RedeemInviteRequest } from '@zdravka/contracts';
import { asMember, staffRouter } from '../http/authenticate.ts';
import { parseJson } from '../http/parse.ts';
import { clientNetwork } from '../http/network.ts';
import { enforceLimit } from '../http/rate-limit.ts';
import { redeemInvite } from '../server/camps/invites.ts';

/** Redeeming is limited harder than other routes, per IP and per user (M1.6). */
export const invitesRoutes = staffRouter().post('/redeem', async (c) => {
  await enforceLimit(c.env.RL_INVITE, `net:${clientNetwork(c)}`);
  await enforceLimit(c.env.RL_INVITE, `user:${c.get('auth').userId}`);
  const { token, demoOnly } = await parseJson(c, RedeemInviteRequest);
  return c.json(await asMember(c, (tx) => redeemInvite(tx, c.get('auth'), token, demoOnly)));
});
