import { describe, expect, it } from '@jest/globals';
import { signatureValue } from './inbox-format';

describe('signatureValue (01 Voice, design mi-M16)', () => {
  it('names the signer and the time without a gendered verb', () => {
    expect(signatureValue('Lenka Šťastná', '2026-07-12T05:36:00Z', 'Europe/Prague')).toBe(
      'Lenka Šťastná, 7:36',
    );
  });
});
