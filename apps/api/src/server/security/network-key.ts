const INFO = 'zdravka:network-quota';

/**
 * The key under which a caller's network is counted for quotas (security
 * M-2, N-2): HMAC-SHA-256 of the network (see `networkOf`) under a key
 * derived from the auth secret with HKDF and its own purpose label (I-3), so
 * it shares no key with Better Auth's own HMACs. Without the secret the
 * stored hash cannot be reversed by trying all IPv4 addresses; the database
 * deletes it after 24 hours.
 */
export async function networkKeyHash(secret: string, network: string): Promise<Uint8Array<ArrayBuffer>> {
  const encode = (text: string) => new TextEncoder().encode(text);
  const base = await crypto.subtle.importKey('raw', encode(secret), 'HKDF', false, ['deriveKey']);
  const key = await crypto.subtle.deriveKey(
    { name: 'HKDF', hash: 'SHA-256', salt: new Uint8Array(0), info: encode(INFO) },
    base,
    { name: 'HMAC', hash: 'SHA-256', length: 256 },
    false,
    ['sign'],
  );
  return new Uint8Array(await crypto.subtle.sign('HMAC', key, encode(network)));
}
