import { describe, expect, it } from '@jest/globals';
import { shouldWipeEndedCamp } from './retention';

describe('device wipe after the camp (ADR-0012 § 8)', () => {
  it('wipes 14 days after the end, only with an empty outbox', () => {
    expect(shouldWipeEndedCamp('2026-07-25', '2026-08-07', 0)).toBe(false);
    expect(shouldWipeEndedCamp('2026-07-25', '2026-08-08', 0)).toBe(true);
    expect(shouldWipeEndedCamp('2026-07-25', '2026-09-01', 2)).toBe(false);
    expect(shouldWipeEndedCamp('2026-07-25', '2026-09-01', null)).toBe(false);
  });
});
