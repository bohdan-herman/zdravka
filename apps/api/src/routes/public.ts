import { DemoParentLinkRequest } from '@zdravka/contracts';
import { Hono } from 'hono';
import { isTurnstileTestSecret } from '../config.ts';
import { ApiError } from '../http/errors.ts';
import { parseJson } from '../http/parse.ts';
import { clientIp, enforceLimit } from '../http/rate-limit.ts';
import type { AppEnv } from '../http/types.ts';
import { withPrisma } from '../server/db/client.ts';
import { provisionWebDemo } from '../server/demo/provision.ts';
import { demoRequesterHash } from '../server/demo/requester.ts';
import { verifyTurnstile } from '../server/demo/turnstile.ts';

/**
 * M7.2b (US-24): the landing page's parent-form demo. No account: Turnstile
 * proves a browser, `RL_DEMO` limits per IP, a keyed daily hash of the IP
 * limits each network to a few demos a day (M-2), the daily cap limits
 * overall. The raw IP is not sent to Cloudflare's siteverify, logged or stored.
 */
export const publicRoutes = new Hono<AppEnv>().use(withPrisma).post('/demo-parent-link', async (c) => {
  await enforceLimit(c.env.RL_DEMO, `ip:${clientIp(c)}`);
  const config = c.get('config');
  const secret = config.TURNSTILE_SECRET_KEY;
  if (!secret) throw new ApiError(503, 'unavailable', 'The web demo is switched off');
  const { turnstileToken } = await parseJson(c, DemoParentLinkRequest);
  const verified = await verifyTurnstile({
    secret,
    token: turnstileToken,
    expectedHostname: new URL(config.PUBLIC_BASE_URL).hostname,
    // L-2: strictness follows the key; test secrets exist only in development (readConfig).
    strict: !isTurnstileTestSecret(secret),
  });
  if (!verified) throw new ApiError(403, 'turnstile_failed', 'Verification failed');
  const requester = await demoRequesterHash(config.BETTER_AUTH_SECRET, clientIp(c));
  return c.json(
    await provisionWebDemo(c.get('prisma'), config.DEMO_DAILY_CAP, config.PUBLIC_BASE_URL, requester),
    201,
  );
});
