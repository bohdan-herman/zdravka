import type { ParentReportResponse } from '@zdravka/contracts';
import { describe, expect, it } from 'vitest';
import { failureOf } from './report-api.ts';
import {
  birthDateFrom,
  dosesLine,
  mappedEntries,
  otherEntries,
  reportCounts,
  watchItems,
} from './report-view.ts';

const report: ParentReportResponse = {
  child: { firstName: 'Tomáš' },
  camp: { name: 'Bobří řeka 2026', startsOn: '2026-07-12', endsOn: '2026-07-30', timezone: 'Europe/Prague' },
  medications: [{ drugName: 'Zyrtec', doseText: '1 tableta', asNeeded: false, given: 13, refused: 1 }],
  entries: [
    {
      kind: 'tick',
      occurredAt: '2026-07-14T08:00:00.000Z',
      summary: 'Klíště, odstraněno celé',
      details: null,
      bodyPoint: { view: 'back', x: 0.5, y: 0.4, region: 'back_upper' },
    },
    {
      kind: 'tick',
      occurredAt: '2026-07-22T08:00:00.000Z',
      summary: 'Klíště v podkolenní jamce',
      details: null,
      bodyPoint: { view: 'back', x: 0.4, y: 0.75, region: 'popliteal_l' },
    },
    {
      kind: 'illness',
      occurredAt: '2026-07-16T10:00:00.000Z',
      summary: 'Rýma',
      details: null,
      bodyPoint: null,
    },
  ],
  publishedAt: '2026-07-25T08:14:00.000Z',
};

describe('parent report (B3)', () => {
  it('counts, numbers the pins in list order and keeps other entries apart', () => {
    expect(reportCounts(report)).toEqual({ ticks: 2, injuries: 0, dosesGiven: 13 });
    expect(mappedEntries(report.entries).map((entry) => entry.number)).toEqual([1, 2]);
    expect(otherEntries(report.entries).map((entry) => entry.summary)).toEqual(['Rýma']);
  });

  it('lists only ticks whose 14-day watch ends after the camp', () => {
    const items = watchItems(report);
    expect(items).toHaveLength(1);
    expect(items[0]).toContain('5. 8. 2026');
  });

  it('accepts only real birth dates', () => {
    expect(birthDateFrom('3', '5', '2015')).toBe('2015-05-03');
    expect(birthDateFrom('31', '2', '2015')).toBeNull();
    expect(birthDateFrom('3', '5', '15')).toBeNull();
  });

  it('maps server answers to B3 states', () => {
    expect(failureOf(403, 'birth_date_mismatch')).toBe('wrong_date');
    expect(failureOf(403, 'forbidden')).toBe('not_published');
    expect(failureOf(429, null)).toBe('rate_limited');
    expect(failureOf(410, null)).toBe('gone');
    expect(dosesLine({ given: 13, refused: 1, asNeeded: false })).toBe('podáno 13 · 1 odmítnuto');
  });
});
