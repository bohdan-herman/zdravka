import fc from 'fast-check';
import { describe, expect, it } from 'vitest';
import { compareCzech, isPlanActiveOn, matchesSearch, searchKey } from './children.ts';
import { declarationDateError, departureBoard } from './declaration.ts';
import { addDays } from './rounds/zoned.ts';

/**
 * QA pass (docs/qa/crud-and-filters.md): property tests for the list helpers
 * every screen shares — search on *Děti* and the departure board, Czech
 * order, plans active today, and the departure board's partition.
 */

const CZECH_LOWER = 'aábcčdďeéěfghiíjklmnňoóprřsštťuúůvwxyýzž';
const CZECH_UPPER = CZECH_LOWER.toLocaleUpperCase('cs');
const czechWord = fc
  .array(fc.constantFrom(...`${CZECH_LOWER}${CZECH_UPPER}`), { minLength: 1, maxLength: 12 })
  .map((letters) => letters.join(''));
const name = fc
  .tuple(fc.constantFrom(...CZECH_UPPER), czechWord)
  .map(([first, rest]) => `${first}${rest.toLocaleLowerCase('cs')}`);
const childNames = fc.record({ firstName: name, lastName: name, groupName: fc.option(czechWord) });
/** Strips the marks the way a user typing without diacritics would. */
const plain = (text: string) => text.normalize('NFD').replace(/\p{M}/gu, '');

describe('search on Děti and the departure board (A7, A12)', () => {
  it('folds every Czech letter to lower-case ASCII', () => {
    expect(searchKey(`${CZECH_LOWER}${CZECH_UPPER}`)).toMatch(/^[a-z]+$/);
    fc.assert(fc.property(czechWord, (word) => searchKey(searchKey(word)) === searchKey(word)));
  });

  it('finds a child by any part of a name, whatever the case and the diacritics', () => {
    fc.assert(
      fc.property(
        childNames,
        fc.nat(),
        fc.nat(),
        fc.constantFrom('as-is', 'upper', 'lower', 'plain'),
        (child, a, b, variant) => {
          const fields = [child.firstName, child.lastName, child.groupName];
          const field = fields[a % 3] ?? child.lastName;
          const start = b % field.length;
          const part = field.slice(start, start + 1 + (a % (field.length - start)));
          const query =
            variant === 'upper'
              ? part.toLocaleUpperCase('cs')
              : variant === 'lower'
                ? part.toLocaleLowerCase('cs')
                : variant === 'plain'
                  ? plain(part)
                  : part;
          return matchesSearch(fields, query) && matchesSearch(fields, `  ${query}  `);
        },
      ),
    );
  });

  it('never finds a child whose fields do not contain the query (no false positives)', () => {
    fc.assert(
      fc.property(childNames, czechWord, (child, query) => {
        const fields = [child.firstName, child.lastName, child.groupName];
        const expected = fields.some(
          (field) => field !== null && searchKey(field).includes(searchKey(query)),
        );
        return matchesSearch(fields, query) === expected;
      }),
    );
  });

  it('matches "Šťastná" from "stastna", "STASTNA" and "šťast", not from "stastny"', () => {
    const fields = ['Adéla', 'Šťastná-Vondráčková', 'Lišky'];
    for (const query of ['stastna', 'STASTNA', 'šťast', 'Šťastná', 'vondrackova', 'LISKY', ' adel ']) {
      expect(matchesSearch(fields, query)).toBe(true);
    }
    expect(matchesSearch(fields, 'stastny')).toBe(false);
  });

  // QA-MOB-1 (fixed): a full name ("Tomáš Novák", the text the row shows) finds the child.
  it('finds a child by the full name the row shows, "First Last"', () => {
    fc.assert(
      fc.property(childNames, (child) =>
        matchesSearch(
          [child.firstName, child.lastName, child.groupName],
          `${child.firstName} ${child.lastName}`,
        ),
      ),
    );
  });
});

describe('Czech order (A7 edge: Intl.Collator("cs"))', () => {
  it('is a consistent order: antisymmetric and agrees with sorting', () => {
    fc.assert(
      fc.property(fc.array(name, { minLength: 2, maxLength: 30 }), (names) => {
        const sorted = [...names].sort(compareCzech);
        for (let i = 1; i < sorted.length; i += 1) {
          if (compareCzech(sorted[i - 1] ?? '', sorted[i] ?? '') > 0) return false;
        }
        return names.every((a) =>
          names.every((b) => Math.sign(compareCzech(a, b)) === -Math.sign(compareCzech(b, a))),
        );
      }),
    );
  });

  it('follows the Czech alphabet: C < Č < D, H < Ch < I, R < Ř < S, S < Š < T, Z < Ž', () => {
    const surnames = [
      'Žák',
      'Zeman',
      'Šafránek',
      'Sýkora',
      'Řehoř',
      'Rybář',
      'Ivan',
      'Chalupa',
      'Hora',
      'Dvořák',
      'Čech',
      'Cibulka',
    ];
    expect([...surnames].sort(compareCzech)).toEqual([
      'Cibulka',
      'Čech',
      'Dvořák',
      'Hora',
      'Chalupa',
      'Ivan',
      'Rybář',
      'Řehoř',
      'Sýkora',
      'Šafránek',
      'Zeman',
      'Žák',
    ]);
  });
});

describe('medicines today (the Děti pill, A7)', () => {
  const day = fc.integer({ min: 0, max: 40 }).map((n) => addDays('2026-07-01', n));
  it('a plan applies exactly on the days between its start and end, unless discontinued', () => {
    fc.assert(
      fc.property(day, fc.option(day), day, fc.boolean(), (startsOn, endsOn, date, discontinued) => {
        const plan = { startsOn, endsOn, discontinuedAt: discontinued ? '2026-07-05T10:00:00.000Z' : null };
        const expected = !discontinued && startsOn <= date && (endsOn === null || date <= endsOn);
        return isPlanActiveOn(plan, date) === expected;
      }),
    );
  });
});

describe('departure board (A12, US-17)', () => {
  const START = '2026-07-12';
  const declaration = fc.record({
    child: fc.integer({ min: 0, max: 39 }),
    offset: fc.integer({ min: -4, max: 0 }),
    minute: fc.integer({ min: 0, max: 10_000 }),
    dismissed: fc.boolean(),
  });

  it('declaration date rule: valid exactly on the departure day and the day before', () => {
    fc.assert(
      fc.property(fc.integer({ min: -30, max: 30 }), (offset) => {
        const error = declarationDateError(addDays(START, offset), START);
        return offset === -1 || offset === 0
          ? error === null
          : error === (offset < -1 ? 'too_early' : 'too_late');
      }),
    );
  });

  it('lists every child once, missing first, and its status comes from its latest kept declaration', () => {
    fc.assert(
      fc.property(
        fc.integer({ min: 0, max: 40 }),
        fc.uniqueArray(declaration, { selector: (d) => d.minute, maxLength: 120 }),
        (count, raw) => {
          const children = Array.from({ length: count }, (_, i) => ({ id: `c${i}` }));
          const declarations = raw.map((d) => ({
            childId: `c${d.child}`,
            declarationDate: addDays(START, d.offset),
            submittedAt: new Date(Date.UTC(2026, 6, 1) + d.minute * 60_000).toISOString(),
            dismissed: d.dismissed,
          }));
          const board = departureBoard(children, declarations, START);

          expect(board.map((row) => row.child.id).sort()).toEqual(children.map((c) => c.id).sort());
          const rank = { missing: 0, too_early: 1, valid: 2 };
          for (let i = 1; i < board.length; i += 1) {
            expect(rank[board[i - 1]?.status ?? 'missing']).toBeLessThanOrEqual(
              rank[board[i]?.status ?? 'missing'],
            );
          }
          for (const row of board) {
            const kept = declarations
              .filter((d) => d.childId === row.child.id && !d.dismissed)
              .sort((a, b) => a.submittedAt.localeCompare(b.submittedAt));
            const latest = kept.at(-1);
            const expected =
              latest === undefined
                ? 'missing'
                : declarationDateError(latest.declarationDate, START) === null
                  ? 'valid'
                  : 'too_early';
            expect(row.status).toBe(expected);
          }
          const counts = { missing: 0, too_early: 0, valid: 0 };
          for (const row of board) counts[row.status] += 1;
          expect(counts.missing + counts.too_early + counts.valid).toBe(count);
        },
      ),
    );
  });
});
