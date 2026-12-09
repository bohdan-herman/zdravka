/**
 * The web demo's per-network key (security M-2): HMAC-SHA-256 over the UTC
 * day and the client IP. The key is derived from the auth secret with a
 * purpose label, so the stored hash cannot be reversed by trying all IPv4
 * addresses without the secret, and the same IP gives a new hash every day.
 */
export async function demoRequesterHash(
  secret: string,
  ip: string,
  now = new Date(),
): Promise<Uint8Array<ArrayBuffer>> {
  const encode = (text: string) => new TextEncoder().encode(text);
  const key = await crypto.subtle.importKey('raw', encode(secret), { name: 'HMAC', hash: 'SHA-256' }, false, [
    'sign',
  ]);
  const day = now.toISOString().slice(0, 10);
  return new Uint8Array(await crypto.subtle.sign('HMAC', key, encode(`zdravka:demo-requester:${day}:${ip}`)));
}
