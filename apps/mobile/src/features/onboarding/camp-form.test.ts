import { describe, expect, it } from '@jest/globals';
import { validateCampForm, type CampForm } from './camp-form';

const ID = '0193f0a0-0000-7000-8000-00000000000a';
const VALID: CampForm = {
  displayName: 'Tereza',
  name: 'Bobří řeka 2026',
  startsOn: '2026-07-11',
  endsOn: '2026-07-25',
  timezone: 'Europe/Prague',
};

describe('validateCampForm', () => {
  it('accepts a complete form', () => {
    expect(validateCampForm(VALID, ID)).toEqual({});
  });

  it('explains every missing or impossible value in Czech', () => {
    expect(validateCampForm({ ...VALID, displayName: ' ', name: 'B', endsOn: '2026-07-01' }, ID)).toEqual({
      displayName: 'Napište své jméno, jak ho uvidí tým.',
      name: 'Napište název tábora (aspoň 2 znaky).',
      endsOn: 'Tábor nemůže skončit dřív, než začne.',
    });
  });

  it('limits a camp to 60 days', () => {
    expect(validateCampForm({ ...VALID, endsOn: '2026-09-30' }, ID).endsOn).toBe(
      'Tábor může trvat nejvýš 60 dní.',
    );
  });
});
