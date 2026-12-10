import { CreateDemoCampRequest } from '@zdravka/contracts';
import { asMember, staffRouter } from '../http/authenticate.ts';
import { parseJson } from '../http/parse.ts';
import { clientNetwork, clientNetworkHash } from '../http/network.ts';
import { enforceLimit } from '../http/rate-limit.ts';
import { provisionAppDemo } from '../server/demo/provision.ts';

/**
 * M7.1 *Vyzkoušet demo* (US-23): `RL_DEMO` per network and per user, the
 * per-user and per-network quotas (M-2, N-2) and the daily cap in SQL.
 */
export const demoRoutes = staffRouter().post('/camps', async (c) => {
  await enforceLimit(c.env.RL_DEMO, `net:${clientNetwork(c)}`);
  await enforceLimit(c.env.RL_DEMO, `user:${c.get('auth').userId}`);
  await parseJson(c, CreateDemoCampRequest);
  const cap = c.get('config').DEMO_DAILY_CAP;
  const requester = await clientNetworkHash(c);
  return c.json(await asMember(c, (tx) => provisionAppDemo(tx, c.get('auth'), cap, requester)), 201);
});
