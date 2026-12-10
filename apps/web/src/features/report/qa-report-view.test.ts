import type { ParentReportResponse, ReportEntry } from '@zdravka/contracts';
import { describe, expect, it } from 'vitest';
import { mappedEntries, otherEntries, reportCounts, watchItems } from './report-view.ts';

/**
 * QA pass (docs/qa/crud-and-filters.md): the lists of the report `/r` (B3) —
 * the pins and the other entries must together show every entry once, and
 * the three counts must equal what the lists show.
 */

const camp = {
  name: 'Bobří řeka 2026',
  startsOn: '2026-07-12',
  endsOn: '2026-07-25',
  timezone: 'Europe/Prague',
};

const tick = (occurredAt: string, summary = 'Klíště'): ReportEntry => ({
  kind: 'tick',
  occurredAt,
  summary,
  details: null,
  bodyPoint: { view: 'front', x: 0.4, y: 0.8, region: 'knee_l' },
});
const injury = (occurredAt: string, summary: string, placed: boolean): ReportEntry => ({
  kind: 'injury',
  occurredAt,
  summary,
  details: null,
  bodyPoint: placed ? { view: 'front', x: 0.6, y: 0.8, region: 'knee_r' } : null,
});
const note = (occurredAt: string, summary: string): ReportEntry => ({
  kind: 'observation',
  occurredAt,
  summary,
  details: null,
  bodyPoint: null,
});

const reportWith = (entries: ReportEntry[], given: number[] = []): ParentReportResponse => ({
  child: { firstName: 'Tomáš' },
  camp,
  medications: given.map((count, i) => ({
    drugName: `Lék ${i + 1}`,
    doseText: '1 tableta',
    asNeeded: i % 2 === 1,
    given: count,
    refused: 0,
  })),
  entries,
  publishedAt: '2026-07-26T08:00:00.000Z',
});

/** Every entry the page renders: numbered pins plus the plain list. */
const shown = (entries: ReportEntry[]) => [...mappedEntries(entries), ...otherEntries(entries)];

describe('report /r lists (B3)', () => {
  it('shows nothing and counts zero for a child without records', () => {
    const report = reportWith([]);
    expect(shown(report.entries)).toEqual([]);
    expect(reportCounts(report)).toEqual({ ticks: 0, injuries: 0, dosesGiven: 0 });
    expect(watchItems(report)).toEqual([]);
  });

  it('shows every entry exactly once across the pins and the list, for every mix of kinds', () => {
    const kinds = [
      (i: number) => tick(`2026-07-1${i}T08:00:00.000Z`, `Klíště ${i}`),
      (i: number) => injury(`2026-07-1${i}T09:00:00.000Z`, `Odřenina ${i}`, true),
      (i: number) => injury(`2026-07-1${i}T10:00:00.000Z`, `Modřina ${i}`, false),
      (i: number) => note(`2026-07-1${i}T11:00:00.000Z`, `Poznámka ${i}`),
    ];
    // Every subset of the four kinds, each with 1–3 entries.
    for (let mask = 0; mask < 16; mask += 1) {
      for (let copies = 1; copies <= 3; copies += 1) {
        const entries = kinds.flatMap((make, k) =>
          mask & (1 << k) ? Array.from({ length: copies }, (_, i) => make(i)) : [],
        );
        expect(shown(entries)).toHaveLength(entries.length);
        const counts = reportCounts(reportWith(entries));
        expect(counts.ticks).toBe(entries.filter((e) => e.kind === 'tick').length);
        expect(counts.injuries).toBe(entries.filter((e) => e.kind === 'injury').length);
        expect(mappedEntries(entries).map((e) => e.number)).toEqual(
          mappedEntries(entries).map((_, i) => i + 1),
        );
      }
    }
  });

  it('keeps two ticks found at once (A5 *Přidat další klíště*: same child and time) as two pins', () => {
    const entries = [tick('2026-07-14T08:00:00.000Z'), tick('2026-07-14T08:00:00.000Z')];
    expect(mappedEntries(entries).map((e) => e.number)).toEqual([1, 2]);
    expect(otherEntries(entries)).toEqual([]);
  });

  // QA-WEB-1 (fixed): an entry without a place stays listed next to a pinned twin (same time and summary).
  it('lists an injury without a place even when a pinned injury has the same time and summary', () => {
    const at = '2026-07-14T14:20:00.000Z';
    const entries = [injury(at, 'Odřenina', true), injury(at, 'Odřenina', false)];
    expect(reportCounts(reportWith(entries)).injuries).toBe(2);
    expect(shown(entries)).toHaveLength(2);
  });

  it('counts the doses given over all medicines, PRN included', () => {
    expect(reportCounts(reportWith([], [13, 2, 0])).dosesGiven).toBe(15);
  });

  it('copes with ~1000 entries: one pin number per placed entry, nothing lost', () => {
    const entries = Array.from({ length: 1000 }, (_, i) => {
      const at = new Date(Date.UTC(2026, 6, 12) + i * 60_000).toISOString();
      return i % 3 === 0
        ? tick(at, `Klíště ${i}`)
        : i % 3 === 1
          ? injury(at, `Úraz ${i}`, i % 2 === 0)
          : note(at, `${i}`);
    });
    expect(shown(entries)).toHaveLength(1000);
    expect(mappedEntries(entries).at(-1)?.number).toBe(entries.filter((e) => e.bodyPoint !== null).length);
  });

  it('lists a tick to watch only when its 14-day watch ends after the camp', () => {
    const report = reportWith([
      tick('2026-07-12T08:00:00.000Z', 'První den'), // watch until 26. 7. > 25. 7.
      tick('2026-07-10T08:00:00.000Z', 'Před táborem'), // until 24. 7. — inside the camp
    ]);
    expect(watchItems(report)).toHaveLength(1);
    expect(watchItems(report)[0]).toContain('26. 7. 2026');
  });
});
