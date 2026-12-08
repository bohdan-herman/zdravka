import { SELF } from 'cloudflare:test';
import { z } from 'zod';

export const BASE = 'http://localhost:8787';

const SignInBody = z.object({ user: z.object({ id: z.uuid(), isAnonymous: z.boolean() }) });

/** Anonymous sign-in as a staff device would do it; returns the bearer token from `set-auth-token`. */
export async function signInAnonymously(ip: string) {
  const res = await SELF.fetch(`${BASE}/api/auth/sign-in/anonymous`, {
    method: 'POST',
    headers: { 'content-type': 'application/json', 'cf-connecting-ip': ip },
    body: '{}',
  });
  if (res.status !== 200) throw new Error(`sign-in failed with ${res.status}`);
  const token = res.headers.get('set-auth-token');
  if (!token) throw new Error('no set-auth-token header');
  const { user } = SignInBody.parse(await res.json());
  return { token, user };
}
