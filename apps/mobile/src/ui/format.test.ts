import { describe, expect, it } from '@jest/globals';
import { addDays, formatDateRange, formatInstant, formatIsoDate, todayIn } from './format';

describe('Czech date formatting', () => {
  it('formats calendar dates without time zone drift', () => {
    expect(formatIsoDate('2026-07-11')).toBe('11. 7. 2026');
    expect(formatDateRange('2026-07-11', '2026-07-25')).toBe('11. 7. – 25. 7. 2026');
  });

  it('says dnes / zítra for near instants in the camp zone', () => {
    const now = new Date('2026-07-15T10:00:00Z');
    expect(formatInstant('2026-07-15T05:41:00Z', 'Europe/Prague', now)).toBe('dnes 7:41');
    expect(formatInstant('2026-07-16T12:20:00Z', 'Europe/Prague', now)).toBe('zítra 14:20');
  });

  it('finds today in a zone and adds days', () => {
    expect(todayIn('Europe/Prague', new Date('2026-07-14T22:30:00Z'))).toBe('2026-07-15');
    expect(addDays('2026-07-30', 3)).toBe('2026-08-02');
  });
});
