import { describe, expect, it } from 'vitest';
import {
  declarationDateError,
  declarationOpen,
  departureBoard,
  suggestedDeclarationDate,
} from './declaration.ts';

describe('declaration date rule (M5.3)', () => {
  it('accepts the departure day and the day before only', () => {
    expect(declarationDateError('2026-07-11', '2026-07-12')).toBeNull();
    expect(declarationDateError('2026-07-12', '2026-07-12')).toBeNull();
    expect(declarationDateError('2026-07-10', '2026-07-12')).toBe('too_early');
    expect(declarationDateError('2026-07-13', '2026-07-12')).toBe('too_late');
    // Across a month boundary.
    expect(declarationDateError('2026-07-31', '2026-08-01')).toBeNull();
  });

  it('suggests a date and opens the form at the right time', () => {
    expect(suggestedDeclarationDate('2026-07-01', '2026-07-12')).toBe('2026-07-11');
    expect(suggestedDeclarationDate('2026-07-12', '2026-07-12')).toBe('2026-07-12');
    expect(declarationOpen('2026-07-10', '2026-07-12')).toBe(false);
    expect(declarationOpen('2026-07-11', '2026-07-12')).toBe(true);
  });
});

describe('departure board (M5.5b)', () => {
  it('lists missing first and ignores dismissed declarations', () => {
    const children = [{ id: 'a' }, { id: 'b' }, { id: 'c' }];
    const board = departureBoard(
      children,
      [
        {
          childId: 'a',
          declarationDate: '2026-07-11',
          submittedAt: '2026-07-11T08:00:00Z',
          dismissed: false,
        },
        {
          childId: 'b',
          declarationDate: '2026-07-01',
          submittedAt: '2026-07-01T08:00:00Z',
          dismissed: false,
        },
        { childId: 'c', declarationDate: '2026-07-12', submittedAt: '2026-07-12T06:00:00Z', dismissed: true },
      ],
      '2026-07-12',
    );
    expect(board.map((row) => [row.child.id, row.status])).toEqual([
      ['c', 'missing'],
      ['b', 'too_early'],
      ['a', 'valid'],
    ]);
  });
});
