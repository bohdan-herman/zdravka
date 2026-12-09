import { afterEach, beforeEach, describe, expect, it, jest } from '@jest/globals';
import { renderHook } from '@testing-library/react-native';
import { searchKey } from '@zdravka/domain';
import type { LocalDb } from '../../local-db/open-database';
import {
  openTestDatabase,
  seedCamp,
  seedChild,
  seedPlan,
  testId,
  type TestDatabase,
} from '../../test/local-db';
import { childListItems, type ChildListItem, type ChildSort } from './child-list';
import { saveChild } from './children-repo';
import { useCampChildren } from './queries';

/**
 * QA (docs/qa/crud-and-filters.md): *Děti* (A7) from the real local database.
 * The screen's own Drizzle query (`useCampChildren`) runs against seeded rows;
 * the list it renders comes from `childListItems` with the same inputs.
 */

let mockDb: LocalDb;
jest.mock('../../local-db/database-context', () => ({ useDatabase: () => ({ database: { db: mockDb } }) }));
jest.mock('drizzle-orm/expo-sqlite', () =>
  jest.requireActual<{ liveQueryModule: () => object }>('../../test/live-query').liveQueryModule(),
);
jest.mock('expo-crypto', () =>
  jest.requireActual<{ cryptoModule: () => object }>('../../test/live-query').cryptoModule(),
);

const TODAY = '2026-07-15';
let test: TestDatabase;
let campId: string;

beforeEach(async () => {
  test = await openTestDatabase();
  mockDb = test.db;
  campId = seedCamp(test.db).id;
});
afterEach(() => test.close());

/** What the screen renders: the hook's rows through the list builder. */
async function screen(query: string, sort: ChildSort = 'group') {
  const { children, plans, pending } = (await renderHook(() => useCampChildren(campId))).result.current;
  const items = childListItems(children, plans, { sort, query, today: TODAY });
  return { items, count: children.length, pending, rows: items.filter((i) => i.type === 'child') };
}
const names = (items: readonly ChildListItem[]) =>
  items.map((item) => (item.type === 'header' ? `# ${item.title}` : item.name));

describe('QA Děti — data from the local DB (A7)', () => {
  it('0 children: no rows, count 0 (first-run empty state)', async () => {
    const { items, count } = await screen('');
    expect(items).toEqual([]);
    expect(count).toBe(0);
  });

  it('lists only this camp’s children; the count equals the rows without a query', async () => {
    seedChild(test.db, campId, { firstName: 'Anna', lastName: 'Malá' });
    seedChild(test.db, campId, { firstName: 'Petr', lastName: 'Velký', groupName: 'Lišky' });
    const other = seedCamp(test.db).id;
    seedChild(test.db, other, { firstName: 'Cizí', lastName: 'Dítě' });
    const { rows, count } = await screen('');
    expect(count).toBe(2);
    expect(rows).toHaveLength(count);
    expect(rows.map((r) => (r.type === 'child' ? r.name : ''))).not.toContain('Cizí Dítě');
  });

  it('a child saved offline on this phone is in the list and marked pending (clock icon)', async () => {
    const id = testId();
    saveChild(
      test.db,
      {
        id,
        campId,
        firstName: 'Ema',
        lastName: 'Nová',
        birthDate: '2015-01-02',
        groupName: 'Vydry',
        guardianName: null,
        guardianPhone: null,
        insurerCode: null,
        allergies: '',
        chronicConditions: '',
        notes: '',
        departedAt: null,
      },
      null,
    );
    const { rows, pending } = await screen('');
    expect(rows.map((r) => r.id)).toEqual([id]);
    expect(pending.has(id)).toBe(true);
  });

  it('a group with one child is a section with one row; ungrouped children come last', async () => {
    seedChild(test.db, campId, { firstName: 'Jan', lastName: 'Hora', groupName: null });
    seedChild(test.db, campId, { firstName: 'Ola', lastName: 'Sólo', groupName: 'Sovy' });
    seedChild(test.db, campId, { firstName: 'Eva', lastName: 'Cibulková', groupName: 'Bobři' });
    seedChild(test.db, campId, { firstName: 'Anna', lastName: 'Čermáková', groupName: 'Bobři' });
    expect(names((await screen('')).items)).toEqual([
      '# Bobři',
      'Eva Cibulková',
      'Anna Čermáková',
      '# Sovy',
      'Ola Sólo',
      '# Bez oddílu',
      'Jan Hora',
    ]);
  });

  it('same-name children are two rows with their own ids', async () => {
    const a = seedChild(test.db, campId, { firstName: 'Jakub', lastName: 'Novák', groupName: 'Vydry' });
    const b = seedChild(test.db, campId, {
      firstName: 'Jakub',
      lastName: 'Novák',
      groupName: 'Vydry',
      birthDate: '2014-02-02',
    });
    const { rows } = await screen('jakub');
    expect(rows.map((r) => r.id).sort()).toEqual([a.id, b.id].sort());
    expect(new Set(rows.map((r) => (r.type === 'child' ? r.age : 0)))).toEqual(new Set([10, 12]));
  });

  it('children without allergies say so (null → *bez alergií*); blank allergies too', async () => {
    seedChild(test.db, campId, { firstName: 'Bez', lastName: 'Alergie', allergies: '' });
    seedChild(test.db, campId, { firstName: 'Mezery', lastName: 'Jen', allergies: '   ' });
    seedChild(test.db, campId, { firstName: 'Má', lastName: 'Alergii', allergies: ' arašídy ' });
    const rows = (await screen('', 'name')).rows;
    expect(rows.map((r) => (r.type === 'child' ? [r.name, r.allergies] : null))).toEqual([
      ['Bez Alergie', null],
      ['Má Alergii', 'arašídy'],
      ['Mezery Jen', null],
    ]);
  });

  it('the pill (medicines today) only for a scheduled plan active today', async () => {
    const active = seedChild(test.db, campId, { firstName: 'A', lastName: 'Aktivní' });
    const prn = seedChild(test.db, campId, { firstName: 'B', lastName: 'Podle potřeby' });
    const ended = seedChild(test.db, campId, { firstName: 'C', lastName: 'Skončený' });
    const stopped = seedChild(test.db, campId, { firstName: 'D', lastName: 'Ukončený' });
    const future = seedChild(test.db, campId, { firstName: 'E', lastName: 'Budoucí' });
    seedPlan(test.db, campId, active.id);
    seedPlan(test.db, campId, prn.id, { asNeeded: true, scheduleTimes: [] });
    seedPlan(test.db, campId, ended.id, { endsOn: '2026-07-14' });
    seedPlan(test.db, campId, stopped.id, { discontinuedAt: '2026-07-14T10:00:00.000Z' });
    seedPlan(test.db, campId, future.id, { startsOn: '2026-07-16' });
    const pill = Object.fromEntries(
      (await screen('', 'name')).rows.map((r) => [
        r.type === 'child' ? r.name : '',
        r.type === 'child' && r.medicinesToday,
      ]),
    );
    expect(pill).toEqual({
      'A Aktivní': true,
      'E Budoucí': false,
      'B Podle potřeby': false,
      'C Skončený': false,
      'D Ukončený': false,
    });
  });

  it('a departed child stays in the list with *Odjezd* (departedAt kept)', async () => {
    seedChild(test.db, campId, {
      firstName: 'Odjel',
      lastName: 'Dřív',
      departedAt: '2026-07-14T08:00:00.000Z',
    });
    const [row] = (await screen('')).rows;
    expect(row).toMatchObject({ departed: true, departedAt: '2026-07-14T08:00:00.000Z' });
  });
});

describe('QA Děti — search with Czech diacritics (A7 No results copy: diacritics-insensitive)', () => {
  beforeEach(() => {
    seedChild(test.db, campId, { firstName: 'Adéla', lastName: 'Šťastná', groupName: 'Lišky' });
    seedChild(test.db, campId, { firstName: 'Bára', lastName: 'Šťastná-Vondráčková', groupName: 'Lišky' });
    seedChild(test.db, campId, { firstName: 'Tomáš', lastName: 'Novák', groupName: 'Vydry' });
    seedChild(test.db, campId, { firstName: 'Čeněk', lastName: 'Řehoř', groupName: 'Bobři' });
  });
  const found = async (query: string) =>
    (await screen(query, 'name')).rows.map((r) => (r.type === 'child' ? r.name : ''));

  it.each([
    ['stastna', ['Adéla Šťastná', 'Bára Šťastná-Vondráčková']],
    ['Šťastná', ['Adéla Šťastná', 'Bára Šťastná-Vondráčková']],
    ['ŠŤASTNÁ', ['Adéla Šťastná', 'Bára Šťastná-Vondráčková']],
    ['STASTNA', ['Adéla Šťastná', 'Bára Šťastná-Vondráčková']],
    ['šťast', ['Adéla Šťastná', 'Bára Šťastná-Vondráčková']],
    ['astn', ['Adéla Šťastná', 'Bára Šťastná-Vondráčková']],
    ['vondrackova', ['Bára Šťastná-Vondráčková']],
    ['adela', ['Adéla Šťastná']],
    ['cenek', ['Čeněk Řehoř']],
    ['rehor', ['Čeněk Řehoř']],
    ['lisky', ['Adéla Šťastná', 'Bára Šťastná-Vondráčková']],
    ['  novak  ', ['Tomáš Novák']],
    ['šimo', []],
  ])('“%s” finds %j', async (query, expected) => {
    expect(await found(query)).toEqual(expected);
  });

  it('an empty or blank query shows everyone', async () => {
    expect(await found('')).toHaveLength(4);
    expect(await found('   ')).toHaveLength(4);
  });

  // QA-MOB-1 (fixed): a full-name query ("Tomáš Novák") finds the child — every word must match a field.
  it('a full-name query “Tomáš Novák” (as the row shows it) finds the child', async () => {
    expect(await found('Tomáš Novák')).toEqual(['Tomáš Novák']);
  });

  // QA-MOB-1 (fixed, same cause): "tomas novak" without diacritics.
  it('a full-name query without diacritics “tomas novak” finds the child', async () => {
    expect(await found('tomas novak')).toEqual(['Tomáš Novák']);
  });
});

describe('QA Děti — filter × sort combinations, exhaustive over a small set', () => {
  const FIRST = ['Šimon', 'Anna', 'Chaim', 'Eliška'];
  const LAST = ['Chalupa', 'Čermáková', 'Hora', 'Šťastná'];
  const GROUPS = ['Vydry', 'Bobři', null] as const;
  const QUERIES = [
    '',
    's',
    'S',
    'š',
    'sim',
    'ch',
    'c',
    'č',
    'stastna',
    'bobri',
    'vydry',
    'x',
    'a',
    'ová',
    'ova',
  ];

  function seedAll() {
    for (const first of FIRST)
      for (const last of LAST)
        for (const group of GROUPS)
          seedChild(test.db, campId, { firstName: first, lastName: last, groupName: group });
  }

  it('every query and sort: exactly the matching children, once each; sections partition them', async () => {
    seedAll();
    const { children, plans } = (await renderHook(() => useCampChildren(campId))).result.current;
    for (const query of QUERIES) {
      const needle = searchKey(query.trim());
      const expected = children
        .filter((c) =>
          [c.firstName, c.lastName, c.groupName ?? ''].some((f) => searchKey(f).includes(needle)),
        )
        .map((c) => c.id)
        .sort();
      for (const sort of ['group', 'name'] as const) {
        const items = childListItems(children, plans, { sort, query, today: TODAY });
        const ids = items.flatMap((i) => (i.type === 'child' ? [i.id] : []));
        expect([...ids].sort()).toEqual(expected);
        expect(new Set(ids).size).toBe(ids.length);
        if (sort === 'name') expect(items.every((i) => i.type === 'child')).toBe(true);
        else {
          // No empty section, and every section's rows belong to its group.
          items.forEach((item, index) => {
            if (item.type === 'header') expect(items[index + 1]?.type).toBe('child');
          });
          let group: string | null = null;
          for (const item of items) {
            if (item.type === 'header') group = item.title;
            else {
              const child = children.find((c) => c.id === item.id);
              expect(child?.groupName ?? 'Bez oddílu').toBe(group);
            }
          }
        }
      }
    }
  });

  it('by surname follows Czech collation (C < Č < H < Ch < Š)', async () => {
    seedAll();
    const { children, plans } = (await renderHook(() => useCampChildren(campId))).result.current;
    const items = childListItems(children, plans, { sort: 'name', query: '', today: TODAY });
    const surnames = items.flatMap((i) => (i.type === 'child' ? [i.name.split(' ').slice(1).join(' ')] : []));
    const order = [...new Set(surnames)];
    expect(order).toEqual(['Čermáková', 'Hora', 'Chalupa', 'Šťastná']);
  });
});

describe('QA Děti — edge data', () => {
  it('~1000 children: every child once, sections sorted, count equals the rows', async () => {
    const groups = ['Vydry', 'Bobři', 'Lišky', 'Sovy', 'Čápi', 'Hříbata', null];
    for (let i = 0; i < 1000; i += 1) {
      seedChild(test.db, campId, {
        firstName: `Dítě${String(i).padStart(4, '0')}`,
        lastName: i % 3 === 0 ? 'Šťastná-Vondráčková' : 'Novák',
        groupName: groups[i % groups.length] ?? null,
      });
    }
    const { items, count, rows } = await screen('');
    expect(count).toBe(1000);
    expect(rows).toHaveLength(1000);
    expect(items.filter((i) => i.type === 'header').map((i) => (i.type === 'header' ? i.title : ''))).toEqual(
      ['Bobři', 'Čápi', 'Hříbata', 'Lišky', 'Sovy', 'Vydry', 'Bez oddílu'],
    );
    expect((await screen('stastna')).rows).toHaveLength(334);
  });

  it('a long Czech name is kept whole in the row (the UI truncates, not the data)', async () => {
    const lastName = 'Šťastná-Vondráčková-Přemyslovská-Žluťoučká'.slice(0, 60);
    seedChild(test.db, campId, { firstName: 'Bára', lastName });
    expect((await screen('zlutouck')).rows[0]).toMatchObject({ name: `Bára ${lastName}` });
  });
});
