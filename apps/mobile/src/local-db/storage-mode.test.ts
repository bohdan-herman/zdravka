import { describe, expect, it } from '@jest/globals';
import { decideStorageMode } from './storage-mode';

describe('decideStorageMode (ADR-0012 § 1a)', () => {
  it.each([
    [{ cipherVersion: '4.6.1 community', isExpoGo: false }, 'encrypted'],
    [{ cipherVersion: '4.6.1 community', isExpoGo: true }, 'encrypted'],
    [{ cipherVersion: null, isExpoGo: true }, 'demo-unencrypted'],
    [{ cipherVersion: null, isExpoGo: false }, 'blocked'],
  ] as const)('%j → %s', (input, mode) => {
    expect(decideStorageMode(input)).toBe(mode);
  });
});
