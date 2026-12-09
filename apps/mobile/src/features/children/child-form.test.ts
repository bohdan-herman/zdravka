import { describe, expect, it } from '@jest/globals';
import { birthDateOf, childFromForm, childToForm, EMPTY_CHILD_FORM, type ChildForm } from './child-form';

const ids = { id: '01938a3b-7c00-7000-8000-000000000001', campId: '01938a3b-7c00-7000-8000-000000000002' };
const form: ChildForm = {
  ...EMPTY_CHILD_FORM,
  firstName: 'Tomáš',
  lastName: 'Novák',
  birthDay: '3',
  birthMonth: '5',
  birthYear: '2016',
  groupName: ' Vydry ',
  allergies: 'arašídy',
  guardianPhone: '+420 777 123 456',
  insurerCode: '111',
};

describe('child form (A9)', () => {
  it('builds the contract input with blanks as null', () => {
    const result = childFromForm(form, ids, '2026-07-15');
    expect(result).toEqual({
      ok: true,
      child: expect.objectContaining({
        birthDate: '2016-05-03',
        groupName: 'Vydry',
        guardianName: null,
        insurerCode: '111',
        departedAt: null,
      }),
    });
  });

  it('rejects impossible and future birth dates', () => {
    expect(birthDateOf({ birthDay: '31', birthMonth: '2', birthYear: '2016' })).toBeNull();
    expect(birthDateOf({ birthDay: '29', birthMonth: '2', birthYear: '2016' })).toBe('2016-02-29');
    const future = childFromForm({ ...form, birthYear: '2027' }, ids, '2026-07-15');
    expect(future).toEqual({ ok: false, errors: { birthDate: 'Datum narození nemůže být v budoucnosti.' } });
  });

  it('explains each invalid field in Czech', () => {
    const result = childFromForm(
      { ...form, firstName: ' ', guardianPhone: 'zavolat mámě' },
      ids,
      '2026-07-15',
    );
    expect(result.ok).toBe(false);
    if (!result.ok) {
      expect(result.errors.firstName).toBe('Napište jméno.');
      expect(result.errors.guardianPhone).toMatch(/^Telefon/);
    }
  });

  it('round-trips a stored child', () => {
    const result = childFromForm(form, ids, '2026-07-15');
    if (!result.ok) throw new Error('form invalid');
    expect(childToForm({ ...result.child, version: 3 })).toEqual({ ...form, groupName: 'Vydry' });
  });
});
