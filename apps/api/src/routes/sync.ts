import { PullQuery, PushRequest } from '@zdravka/contracts';
import { asMember, staffRouter } from '../http/authenticate.ts';
import { parseJson, parseValue } from '../http/parse.ts';
import { pullChanges } from '../server/sync/pull.ts';
import { pushMutations } from '../server/sync/push.ts';

/** Offline sync (ADR-0008). Both need an active membership of the camp. */
export const syncRoutes = staffRouter()
  .get('/pull', async (c) => {
    const query = parseValue(PullQuery, c.req.query());
    return c.json(await asMember(c, (tx) => pullChanges(tx, c.get('auth'), query)));
  })
  .post('/push', async (c) => {
    const request = await parseJson(c, PushRequest);
    return c.json(await asMember(c, (tx) => pushMutations(tx, c.get('auth'), request)));
  });
