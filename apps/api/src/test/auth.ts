import { SELF } from 'cloudflare:test';
import { z } from 'zod';

export const BASE = 'http://localhost:8787';

const SignInBody = z.object({
  token: z.string(),
  user: z.object({ id: z.uuid(), isAnonymous: z.boolean() }),
});

/**
 * Anonymous sign-in as a staff device would do it. `token` is the signed bearer
 * token from `set-auth-token`; `rawToken` is the unsigned value from the body.
 */
export async function signInAnonymously(ip: string) {
  const res = await SELF.fetch(`${BASE}/api/auth/sign-in/anonymous`, {
    method: 'POST',
    headers: { 'content-type': 'application/json', 'cf-connecting-ip': ip },
    body: '{}',
  });
  if (res.status !== 200) throw new Error(`sign-in failed with ${res.status}`);
  const token = res.headers.get('set-auth-token');
  if (!token) throw new Error('no set-auth-token header');
  const { token: rawToken, user } = SignInBody.parse(await res.json());
  return { token, rawToken, user };
}
