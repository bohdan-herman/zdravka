import { describe, expect, it } from '@jest/globals';
import { childListItems, type ListChild } from './child-list';

const child = (id: string, firstName: string, lastName: string, groupName: string | null): ListChild => ({
  id,
  firstName,
  lastName,
  birthDate: '2016-05-03',
  groupName,
  allergies: '',
  departedAt: null,
});

const children = [
  child('1', 'Šimon', 'Chalupa', 'Vydry'),
  child('2', 'Anna', 'Čermáková', 'Bobři'),
  child('3', 'Eva', 'Cibulková', 'Vydry'),
  child('4', 'Jan', 'Hora', null),
];

describe('childListItems (A7)', () => {
  it('groups by oddíl with Czech order and the ungrouped last', () => {
    const items = childListItems(children, [], { sort: 'group', query: '', today: '2026-07-15' });
    expect(items.map((item) => (item.type === 'header' ? `# ${item.title}` : item.name))).toEqual([
      '# Bobři',
      'Anna Čermáková',
      '# Vydry',
      'Eva Cibulková',
      'Šimon Chalupa',
      '# Bez oddílu',
      'Jan Hora',
    ]);
  });

  it('sorts by surname with Ch after H', () => {
    const items = childListItems(children, [], { sort: 'name', query: '', today: '2026-07-15' });
    expect(items.map((item) => (item.type === 'child' ? item.name : ''))).toEqual([
      'Eva Cibulková',
      'Anna Čermáková',
      'Jan Hora',
      'Šimon Chalupa',
    ]);
  });

  it('finds children without diacritics and marks medicines today', () => {
    const plans = [
      { childId: '1', asNeeded: false, startsOn: '2026-07-11', endsOn: null, discontinuedAt: null },
    ];
    const items = childListItems(children, plans, { sort: 'name', query: 'simo', today: '2026-07-15' });
    expect(items).toEqual([
      {
        type: 'child',
        id: '1',
        name: 'Šimon Chalupa',
        allergies: null,
        age: 10,
        medicinesToday: true,
        departed: false,
        departedAt: null,
        phone: null,
      },
    ]);
  });

  // mi-M23: the long-press sheet calls the guardian, so the row carries the phone.
  it('carries the guardian phone, null when blank', () => {
    const withPhone = children.map((child) => ({ ...child, guardianPhone: ' +420 601 234 567 ' }));
    expect(
      childListItems(withPhone, [], { sort: 'name', query: 'simo', today: '2026-07-15' })[0],
    ).toMatchObject({
      phone: '+420 601 234 567',
    });
    const blank = children.map((child) => ({ ...child, guardianPhone: '  ' }));
    expect(childListItems(blank, [], { sort: 'name', query: 'simo', today: '2026-07-15' })[0]).toMatchObject({
      phone: null,
    });
  });

  // mi-M23: the row says *Odjezd {when}*, so it needs the instant, not only a flag.
  it('keeps when a child left', () => {
    const left = children.map((child) => ({ ...child, departedAt: '2026-07-14T08:30:00Z' }));
    const [item] = childListItems(left, [], { sort: 'name', query: 'simo', today: '2026-07-15' });
    expect(item).toMatchObject({ departed: true, departedAt: '2026-07-14T08:30:00Z' });
  });
});
