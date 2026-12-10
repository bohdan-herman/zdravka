import { describe, expect, it } from 'vitest';
import { ageOn, compareCzech, isPlanActiveOn, matchesSearch, searchKey } from './children.ts';

describe('child list helpers', () => {
  it('sorts by Czech rules', () => {
    expect(['Chalupa', 'Hora', 'Čech', 'Cibulka'].sort(compareCzech)).toEqual([
      'Cibulka',
      'Čech',
      'Hora',
      'Chalupa',
    ]);
  });

  it('searches without diacritics', () => {
    expect(searchKey('Šimon Řehoř')).toBe('simon rehor');
    expect(matchesSearch(['Šimon', 'Novák', 'Vydry'], 'simo')).toBe(true);
    expect(matchesSearch(['Šimon', 'Novák', null], 'vydry')).toBe(false);
    expect(matchesSearch(['Šimon'], '  ')).toBe(true);
    expect(matchesSearch(['Tomáš', 'Novák', 'Vydry'], 'tomas  novak')).toBe(true);
    expect(matchesSearch(['Tomáš', 'Novák', 'Vydry'], 'Novák Tomáš')).toBe(true);
    expect(matchesSearch(['Tomáš', 'Novák', 'Vydry'], 'Tomáš Dvořák')).toBe(false);
  });

  it('counts full years', () => {
    expect(ageOn('2016-05-03', '2026-05-02')).toBe(9);
    expect(ageOn('2016-05-03', '2026-05-03')).toBe(10);
    expect(() => ageOn('3. 5. 2016', '2026-05-03')).toThrow(RangeError);
  });

  it('knows when a plan applies', () => {
    const plan = { startsOn: '2026-07-11', endsOn: '2026-07-14', discontinuedAt: null };
    expect(isPlanActiveOn(plan, '2026-07-11')).toBe(true);
    expect(isPlanActiveOn(plan, '2026-07-15')).toBe(false);
    expect(isPlanActiveOn({ ...plan, discontinuedAt: '2026-07-12T08:00:00Z' }, '2026-07-12')).toBe(false);
  });
});
