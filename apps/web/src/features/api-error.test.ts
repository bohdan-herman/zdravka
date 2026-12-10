import { describe, expect, it } from 'vitest';
import { errorInfo } from './api-error.ts';

describe('client error parsing (mi-W17)', () => {
  it('keeps the code when the body has fields the client does not know', () => {
    expect(errorInfo({ error: { code: 'birth_date_mismatch', message: 'x', requestId: 'r1' } })).toEqual({
      code: 'birth_date_mismatch',
      attemptsLeft: null,
    });
  });

  it('reads the attempts left of the report gate (H-2)', () => {
    expect(errorInfo({ error: { code: 'birth_date_mismatch', message: 'x', attemptsLeft: 3 } })).toEqual({
      code: 'birth_date_mismatch',
      attemptsLeft: 3,
    });
  });

  it('returns nothing for a body that is not an error', () => {
    expect(errorInfo(null)).toEqual({ code: null, attemptsLeft: null });
    expect(errorInfo('<html>')).toEqual({ code: null, attemptsLeft: null });
  });
});
