import { describe, expect, it } from 'vitest';
import { purgeAfter } from './retention.ts';

describe('purgeAfter', () => {
  it.each([
    ['2026-07-18', '2027-01-18'],
    ['2026-06-30', '2026-12-30'],
    ['2026-08-31', '2027-02-28'],
    ['2027-08-31', '2028-02-29'],
    ['2026-12-31', '2027-06-30'],
    ['2026-03-31', '2026-09-30'],
  ])('%s → %s', (endsOn, expected) => {
    expect(purgeAfter(endsOn)).toBe(expected);
  });

  it.each(['2026-02-30', '2026-13-01', '2026-7-18', '18.07.2026', ''])('rejects %j', (input) => {
    expect(() => purgeAfter(input)).toThrow(RangeError);
  });
});
