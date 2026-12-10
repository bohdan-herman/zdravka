import { describe, expect, it } from '@jest/globals';
import { addDays, formatDateRange, formatInstant, formatIsoDate, NBSP, todayIn } from './format';

describe('Czech date formatting', () => {
  it('formats calendar dates without time zone drift', () => {
    expect(formatIsoDate('2026-07-11')).toBe('11.\u00a07.\u00a02026');
  });

  it('writes a range with the shared month and year once, en dash, no break inside dates (design mi-M28)', () => {
    expect(formatDateRange('2026-07-12', '2026-07-25')).toBe('12.–25.\u00a07.\u00a02026');
    expect(formatDateRange('2026-07-28', '2026-08-03')).toBe('28.\u00a07.–3.\u00a08.\u00a02026');
    expect(formatDateRange('2026-12-30', '2027-01-02')).toBe('30.\u00a012.\u00a02026–2.\u00a01.\u00a02027');
    expect(formatDateRange('2026-07-12', '2026-07-25')).not.toContain(' ');
  });

  it('says dnes / zítra for near instants in the camp zone', () => {
    const now = new Date('2026-07-15T10:00:00Z');
    expect(formatInstant('2026-07-15T05:41:00Z', 'Europe/Prague', now)).toBe(`dnes${NBSP}7:41`);
    expect(formatInstant('2026-07-16T12:20:00Z', 'Europe/Prague', now)).toBe(`zítra${NBSP}14:20`);
  });

  it('finds today in a zone and adds days', () => {
    expect(todayIn('Europe/Prague', new Date('2026-07-14T22:30:00Z'))).toBe('2026-07-15');
    expect(addDays('2026-07-30', 3)).toBe('2026-08-02');
  });
});
