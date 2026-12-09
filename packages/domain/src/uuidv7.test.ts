import { describe, expect, it } from 'vitest';
import { uuidv7 } from './uuidv7.ts';

const RANDOM = new Uint8Array([0xff, 0xff, 0xff, 0xff, 0xff, 0xff, 0xff, 0xff, 0xff, 0xff]);

describe('uuidv7', () => {
  it('encodes the timestamp, version and variant', () => {
    const id = uuidv7(0x0193f0a0_1234, RANDOM);
    expect(id).toMatch(/^0193f0a0-1234-7fff-bfff-ffffffffffff$/);
  });

  it('sorts by time', () => {
    const earlier = uuidv7(1_700_000_000_000, RANDOM);
    const later = uuidv7(1_700_000_000_001, new Uint8Array(10));
    expect(earlier < later).toBe(true);
  });

  it('rejects too little randomness and impossible timestamps', () => {
    expect(() => uuidv7(1, new Uint8Array(9))).toThrow(RangeError);
    expect(() => uuidv7(-1, RANDOM)).toThrow(RangeError);
  });
});
