import { describe, expect, it } from '@jest/globals';
import { blockedAnnouncement, firstInvalid, prefillCalloutTitle, prefilledKeys } from './editor-form';

describe('editor form rules', () => {
  // MJ-13: a blocked save moves focus to the first invalid field in screen order.
  it('finds the first invalid field in screen order', () => {
    const order = ['firstName', 'lastName', 'guardianPhone'] as const;
    expect(firstInvalid(order, { guardianPhone: 'x', lastName: 'y' })).toBe('lastName');
    expect(firstInvalid(order, {})).toBeNull();
  });

  it('announces every error once, ordered fields first', () => {
    expect(
      blockedAnnouncement(['firstName', 'lastName'] as const, {
        birthDate: 'Datum narození chybí.',
        lastName: 'Příjmení chybí.',
      }),
    ).toBe('Nejde uložit. Příjmení chybí. Datum narození chybí.');
  });

  // MJ-15: only the values a parent changed are marked.
  it('marks the keys the parent changed', () => {
    const base = { allergies: '', guardianName: '', insurerCode: '111', times: ['08:00'] };
    const prefilled = { allergies: 'arašídy', guardianName: '', insurerCode: '211', times: ['08:00'] };
    expect([...prefilledKeys(base, prefilled)]).toEqual(['allergies', 'insurerCode']);
  });

  it('names the submitter and the day in the camp zone', () => {
    expect(
      prefillCalloutTitle(
        { submitter: 'Petra Nováková', submittedAt: '2026-07-09T22:30:00Z' },
        'Europe/Prague',
      ),
    ).toBe('Údaje z dotazníku (Petra Nováková, 10. 7.). Zkontrolujte je.');
  });
});
