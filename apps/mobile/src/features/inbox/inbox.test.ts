import { describe, expect, it } from '@jest/globals';
import { EMPTY_CHILD_FORM } from '../children/child-form';
import { boardLine } from './BoardSummary';
import {
  tabBadgeText,
  filterItems,
  inboxBadge,
  inboxItems,
  questionnairePrefill,
  type ReviewInput,
  type SubmissionInput,
} from './inbox';

const CHILD = { id: 'c1', firstName: 'Tomáš', lastName: 'Novák', groupName: 'Vydry' };
const declaration = (id: string, date: string, submittedAt: string): SubmissionInput => ({
  id,
  childId: 'c1',
  kind: 'declaration',
  declarationDate: date,
  submittedAt,
  payload: JSON.stringify({
    schemaVersion: 1,
    declarationDate: date,
    signerName: 'Petra Nováková',
    statements: { noSymptoms: true, noQuarantine: true, noKnownContact: true },
    signature: { method: 'typed' },
  }),
});

describe('Došlé (A11, US-16)', () => {
  it('orders newest first, checks the date rule and marks replacements', () => {
    const items = inboxItems(
      [
        declaration('a', '2026-07-09', '2026-07-09T08:00:00Z'),
        declaration('b', '2026-07-11', '2026-07-11T18:00:00Z'),
      ],
      [],
      [CHILD],
      '2026-07-12',
    );
    expect(items.map((i) => i.id)).toEqual(['b', 'a']);
    expect(items[0]?.declaration).toEqual({ check: 'valid', date: '2026-07-11', signer: 'Petra Nováková' });
    expect(items[0]?.replacesAt).toBe('2026-07-09T08:00:00Z');
    expect(items[1]?.declaration?.check).toBe('too_early');
  });

  it('takes the state from the latest review and filters by it', () => {
    const reviews: ReviewInput[] = [
      { submissionId: 'a', outcome: 'flagged', recordedAt: '2026-07-10T08:00:00Z' },
      { submissionId: 'a', outcome: 'accepted', recordedAt: '2026-07-10T09:00:00Z' },
    ];
    const items = inboxItems(
      [
        declaration('a', '2026-07-11', '2026-07-09T08:00:00Z'),
        declaration('b', '2026-07-11', '2026-07-11T08:00:00Z'),
      ],
      reviews,
      [CHILD],
      '2026-07-12',
    );
    expect(items.find((i) => i.id === 'a')?.state).toBe('accepted');
    expect(filterItems(items, 'unread').map((i) => i.id)).toEqual(['b']);
    expect(filterItems(items, 'flagged')).toEqual([]);
  });

  it('badges missing declarations in the window, unread otherwise', () => {
    const items = inboxItems(
      [declaration('a', '2026-07-11', '2026-07-11T08:00:00Z')],
      [],
      [CHILD],
      '2026-07-12',
    );
    const board = [{ status: 'valid' }, { status: 'missing' }, { status: 'too_early' }];
    expect(inboxBadge(items, board, '2026-07-11', '2026-07-12')).toEqual({
      count: 2,
      label: 'Došlé, 2 děti bez platného prohlášení',
    });
    expect(inboxBadge(items, board, '2026-07-01', '2026-07-12')).toEqual({
      count: 1,
      label: 'Došlé, 1 nepřečtená',
    });
  });

  it('caps the tab badge at 99+ (design mi-M18)', () => {
    expect(tabBadgeText(7)).toBe('7');
    expect(tabBadgeText(99)).toBe('99');
    expect(tabBadgeText(100)).toBe('99+');
    // No badge at all at zero: a text badge is shown even when marked hidden.
    expect(tabBadgeText(0)).toBeNull();
  });

  it('counts with Czech plurals (design mi-M14)', () => {
    expect(boardLine({ missing: 3, too_early: 1, valid: 1 })).toBe('3 chybí · 1 příliš brzy · 1 platné z 5');
    expect(boardLine({ missing: 0, too_early: 0, valid: 42 })).toBe(
      '0 chybí · 0 příliš brzy · 42 platných z 42',
    );
    expect(inboxBadge([], [{ status: 'missing' }], '2026-07-11', '2026-07-12').label).toBe(
      'Došlé, 1 dítě bez platného prohlášení',
    );
  });

  it('merges a questionnaire into the child form without duplicating text', () => {
    const form = questionnairePrefill(
      { ...EMPTY_CHILD_FORM, allergies: 'pyl' },
      {
        schemaVersion: 1,
        guardian: { name: 'Petra Nováková', phone: '777 123 456' },
        insurerCode: '111',
        allergies: 'pyl',
        conditions: 'astma',
        medicines: [],
        documentIds: [],
      },
    );
    expect(form).toMatchObject({
      allergies: 'pyl',
      chronicConditions: 'astma',
      guardianPhone: '777 123 456',
      insurerCode: '111',
    });
  });
});
