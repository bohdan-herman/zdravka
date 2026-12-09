import { describe, expect, it } from 'vitest';
import { demoRequesterHash } from './requester.ts';

const SECRET = 'test-secret-that-is-long-enough-1234567890';
const DAY = new Date('2026-07-10T08:00:00Z');

describe('demo requester hash (M-2)', () => {
  it('is 32 bytes, stable within a day and different per IP', async () => {
    const a = await demoRequesterHash(SECRET, '192.0.2.1', DAY);
    expect(a.byteLength).toBe(32);
    expect(await demoRequesterHash(SECRET, '192.0.2.1', new Date('2026-07-10T23:00:00Z'))).toEqual(a);
    expect(await demoRequesterHash(SECRET, '192.0.2.2', DAY)).not.toEqual(a);
  });

  it('changes every day and with the secret', async () => {
    const a = await demoRequesterHash(SECRET, '192.0.2.1', DAY);
    expect(await demoRequesterHash(SECRET, '192.0.2.1', new Date('2026-07-11T08:00:00Z'))).not.toEqual(a);
    expect(await demoRequesterHash(`${SECRET}x`, '192.0.2.1', DAY)).not.toEqual(a);
  });
});
