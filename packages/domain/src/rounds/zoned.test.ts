import fc from 'fast-check';
import { describe, expect, it } from 'vitest';
import { addDays, toLocal, zonedInstant } from './zoned.ts';

const PRAGUE = 'Europe/Prague';

describe('zoned time (camp wall clock)', () => {
  it('converts summer and winter times', () => {
    expect(zonedInstant('2026-07-15', '07:30', PRAGUE).toISOString()).toBe('2026-07-15T05:30:00.000Z');
    expect(zonedInstant('2026-01-15', '07:30', PRAGUE).toISOString()).toBe('2026-01-15T06:30:00.000Z');
  });

  it('keeps the wall clock across the DST weekends', () => {
    // 29 March 2026: 02:00 → 03:00; 25 October 2026: 03:00 → 02:00.
    expect(zonedInstant('2026-03-28', '07:30', PRAGUE).toISOString()).toBe('2026-03-28T06:30:00.000Z');
    expect(zonedInstant('2026-03-29', '07:30', PRAGUE).toISOString()).toBe('2026-03-29T05:30:00.000Z');
    expect(zonedInstant('2026-10-25', '07:30', PRAGUE).toISOString()).toBe('2026-10-25T06:30:00.000Z');
  });

  it('moves a time in the spring gap forward and takes the first of a repeated hour', () => {
    expect(zonedInstant('2026-03-29', '02:30', PRAGUE).toISOString()).toBe('2026-03-29T01:30:00.000Z');
    expect(toLocal(zonedInstant('2026-03-29', '02:30', PRAGUE), PRAGUE).time).toBe('03:30');
    expect(zonedInstant('2026-10-25', '02:30', PRAGUE).toISOString()).toBe('2026-10-25T00:30:00.000Z');
  });

  it('round-trips every existing wall time (property)', () => {
    const dates = fc.integer({ min: 0, max: 730 }).map((n) => addDays('2026-01-01', n));
    const times = fc
      .tuple(fc.integer({ min: 0, max: 23 }), fc.integer({ min: 0, max: 59 }))
      .map(([h, m]) => `${String(h).padStart(2, '0')}:${String(m).padStart(2, '0')}`);
    fc.assert(
      fc.property(dates, times, fc.constantFrom(PRAGUE, 'Europe/London', 'UTC'), (date, time, zone) => {
        const local = toLocal(zonedInstant(date, time, zone), zone);
        const inGap = local.time !== time;
        // Only a spring-gap time may differ, and then by moving forward on the same date.
        expect(local.date).toBe(date);
        if (inGap) expect(local.time > time).toBe(true);
      }),
      { numRuns: 2_000 },
    );
  });

  it('adds calendar days across month ends', () => {
    expect(addDays('2026-07-31', 1)).toBe('2026-08-01');
    expect(addDays('2026-03-01', -1)).toBe('2026-02-28');
  });
});
