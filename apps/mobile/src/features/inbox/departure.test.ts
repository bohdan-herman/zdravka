import { describe, expect, it } from '@jest/globals';
import { callUrl, searchBoard, type BoardRow } from './departure';

const row = (firstName: string, lastName: string, groupName: string | null): BoardRow => ({
  child: { id: firstName, firstName, lastName, groupName, guardianPhone: null },
  status: 'missing',
  declarationDate: null,
});

describe('Tabule odjezdu (A12)', () => {
  it('searches without diacritics, by name or group', () => {
    const rows = [row('Kryštof', 'Růžička', 'Lišky'), row('Adéla', 'Šťastná', 'Vydry')];
    expect(searchBoard(rows, 'ruz').map((r) => r.child.id)).toEqual(['Kryštof']);
    expect(searchBoard(rows, 'vydry').map((r) => r.child.id)).toEqual(['Adéla']);
    expect(searchBoard(rows, ' ')).toHaveLength(2);
  });

  it('calls only a usable phone number', () => {
    expect(callUrl('+420 777 123 456')).toBe('tel:+420777123456');
    expect(callUrl(null)).toBeNull();
    expect(callUrl('12')).toBeNull();
  });
});
