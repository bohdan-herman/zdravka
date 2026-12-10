import { z } from 'zod';
import { log } from '../../http/logger.ts';

const SITEVERIFY_URL = 'https://challenges.cloudflare.com/turnstile/v0/siteverify';
/** The widget's `data-action` on the landing page; checked on the answer. */
export const TURNSTILE_ACTION = 'demo_parent_link';

const SiteverifyResponse = z.object({
  success: z.boolean(),
  hostname: z.string().optional(),
  action: z.string().optional(),
  'error-codes': z.array(z.string()).optional(),
});

/** Why a check failed, for the log: Cloudflare's error codes, never the token or secret. */
function fail(reason: string, extra: Readonly<Record<string, string | boolean>> = {}): false {
  log('warn', { event: 'turnstile_failed', reason, ...extra });
  return false;
}

/**
 * Server-side Turnstile check (M7.2b, T-42). Tokens are single-use and
 * expire after 5 minutes; a replay fails at Cloudflare (`timeout-or-duplicate`).
 * With real keys the hostname and action must match; Cloudflare's test keys
 * answer `example.com` and no action, so the caller turns the checks off for
 * a test secret, which only development accepts (L-2).
 */
export async function verifyTurnstile(
  input: { secret: string; token: string; expectedHostname: string; strict: boolean },
  fetchImpl: typeof fetch = fetch,
): Promise<boolean> {
  let response: Response;
  try {
    response = await fetchImpl(SITEVERIFY_URL, {
      method: 'POST',
      headers: { 'content-type': 'application/json' },
      body: JSON.stringify({
        secret: input.secret,
        response: input.token,
        idempotency_key: crypto.randomUUID(),
      }),
    });
  } catch {
    return fail('siteverify_unreachable');
  }
  if (!response.ok) return fail('siteverify_http', { status: String(response.status) });
  const parsed = SiteverifyResponse.safeParse(await response.json().catch(() => null));
  if (!parsed.success) return fail('siteverify_malformed');
  if (!parsed.data.success) {
    return fail('rejected', { errorCodes: (parsed.data['error-codes'] ?? []).join(',') || 'none' });
  }
  if (!input.strict) return true;
  const hostnameOk = parsed.data.hostname === input.expectedHostname;
  const actionOk = parsed.data.action === TURNSTILE_ACTION;
  if (hostnameOk && actionOk) return true;
  return fail('mismatch', { hostnameOk, actionOk });
}
