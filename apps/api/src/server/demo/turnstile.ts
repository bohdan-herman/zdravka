import { z } from 'zod';

const SITEVERIFY_URL = 'https://challenges.cloudflare.com/turnstile/v0/siteverify';
/** The widget's `data-action` on the landing page; checked on the answer. */
export const TURNSTILE_ACTION = 'demo_parent_link';

const SiteverifyResponse = z.object({
  success: z.boolean(),
  hostname: z.string().optional(),
  action: z.string().optional(),
});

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
    return false;
  }
  if (!response.ok) return false;
  const parsed = SiteverifyResponse.safeParse(await response.json().catch(() => null));
  if (!parsed.success || !parsed.data.success) return false;
  if (!input.strict) return true;
  return parsed.data.hostname === input.expectedHostname && parsed.data.action === TURNSTILE_ACTION;
}
