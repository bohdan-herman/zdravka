import { describe, expect, it } from 'vitest';
import { currentEntries, doseCounts } from './reports.ts';

describe('family report (US-19)', () => {
  it('counts doses per plan and lets undo cancel a given dose', () => {
    const counts = doseCounts([
      { planId: 'a', status: 'given' },
      { planId: 'a', status: 'given' },
      { planId: 'a', status: 'undone' },
      { planId: 'a', status: 'refused' },
      { planId: 'b', status: 'absent' },
    ]);
    expect(counts.get('a')).toEqual({ given: 1, refused: 1 });
    expect(counts.get('b')).toEqual({ given: 0, refused: 0 });
  });

  it('keeps only the latest version of a corrected entry', () => {
    const entries = [
      { id: '1', supersedesId: null },
      { id: '2', supersedesId: '1' },
      { id: '3', supersedesId: null },
    ];
    expect(currentEntries(entries).map((e) => e.id)).toEqual(['2', '3']);
  });
});
