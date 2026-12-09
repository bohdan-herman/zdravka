import { describe, expect, it } from 'vitest';
import { currentEntries, doseCounts, type ReportDose } from './reports.ts';

const SLOT_1 = '2026-08-03T05:30:00.000Z';
const SLOT_2 = '2026-08-03T17:30:00.000Z';
let ids = 0;
const dose = (overrides: Partial<ReportDose>): ReportDose => ({
  id: `d${(ids += 1)}`,
  planId: 'a',
  slotAt: SLOT_1,
  status: 'given',
  recordedAt: `2026-08-03T05:${String(30 + ids).padStart(2, '0')}:00.000Z`,
  recordedByName: 'Tereza',
  deviceId: 'phone-a',
  ...overrides,
});

describe('family report (US-19)', () => {
  it('counts each slot once, by its latest standing record', () => {
    const counts = doseCounts(
      [
        dose({ status: 'refused' }),
        dose({ status: 'given' }), // slot 1 corrected: refused → given
        dose({ slotAt: SLOT_2, status: 'refused' }),
        dose({ slotAt: SLOT_2, status: 'undone' }), // slot 2 undone: open again
        dose({ planId: 'b', status: 'absent' }),
      ],
      [],
    );
    expect(counts.get('a')).toEqual({ given: 1, refused: 0 });
    expect(counts.get('b')).toEqual({ given: 0, refused: 0 });
  });

  it('lets the medic’s latest review decide a dose two phones gave', () => {
    const first = dose({ deviceId: 'phone-a' });
    const second = dose({ deviceId: 'phone-b' });
    const review = (outcome: string, minute: number) => ({
      doseEventId: first.id,
      outcome,
      recordedAt: `2026-08-03T08:${minute}:00.000Z`,
    });
    expect(doseCounts([first, second], []).get('a')).toEqual({ given: 2, refused: 0 });
    expect(doseCounts([first, second], [review('one_dose_given', 10)]).get('a')?.given).toBe(1);
    expect(
      doseCounts([first, second], [review('one_dose_given', 10), review('two_doses_given', 20)]).get('a')
        ?.given,
    ).toBe(2);
    expect(doseCounts([first, second], [review('unclear', 10)]).get('a')?.given).toBe(2);
  });

  it('counts doses without a slot one by one', () => {
    const counts = doseCounts(
      [dose({ slotAt: null }), dose({ slotAt: null }), dose({ slotAt: null, status: 'refused' })],
      [],
    );
    expect(counts.get('a')).toEqual({ given: 2, refused: 1 });
  });

  it('keeps only entries that nothing corrects, whoever may read the correction', () => {
    const entries = [{ id: '1' }, { id: '2' }, { id: '3' }];
    expect(currentEntries(entries, new Set(['1', '3'])).map((e) => e.id)).toEqual(['2']);
  });
});
