import { describe, expect, it } from 'vitest';
import { networkKeyHash } from './network-key.ts';

const SECRET = 'test-secret-that-is-long-enough-1234567890';
const hex = (bytes: Uint8Array) => Array.from(bytes, (b) => b.toString(16).padStart(2, '0')).join('');

describe('network key hash (M-2, N-2, I-3)', () => {
  it('is HMAC-SHA-256 under an HKDF-derived key, not under the secret itself', async () => {
    // Known answer computed with Node's crypto.hkdfSync (salt empty, info "zdravka:network-quota").
    expect(hex(await networkKeyHash(SECRET, '2001:db8:1:2::/64'))).toBe(
      '238ff4e5a54cb3e0a84cdfd8656058dfe69fbabd9738b8523fb3b24fc81bf38c',
    );
    // HMAC keyed with the raw secret, which I-3 replaced.
    expect(hex(await networkKeyHash(SECRET, '2001:db8:1:2::/64'))).not.toBe(
      '5812c986d0d113705991a3fc883ea94e35bd2478cab3683a5bae5970cfc3088d',
    );
  });

  it('is 32 bytes and differs per network and per secret', async () => {
    const a = await networkKeyHash(SECRET, '192.0.2.1');
    expect(a.byteLength).toBe(32);
    expect(await networkKeyHash(SECRET, '192.0.2.1')).toEqual(a);
    expect(await networkKeyHash(SECRET, '192.0.2.2')).not.toEqual(a);
    expect(await networkKeyHash(`${SECRET}x`, '192.0.2.1')).not.toEqual(a);
  });
});
