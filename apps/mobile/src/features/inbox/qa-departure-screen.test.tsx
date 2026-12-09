import { afterEach, beforeEach, describe, expect, it, jest } from '@jest/globals';
import { fireEvent, render, screen } from '@testing-library/react-native';
import type { LocalCamp } from '../../local-db/camps-repo';
import type { LocalDb } from '../../local-db/open-database';
import { parentSubmissions } from '../../local-db/schema';
import { openTestDatabase, seedCamp, seedChild, testId, type TestDatabase } from '../../test/local-db';
import { DepartureScreen } from './DepartureScreen';

/**
 * QA (docs/qa/crud-and-filters.md): *Tabule odjezdu* (A12) rendered from the
 * real local database — the three counts equal the rows listed under them,
 * missing first, and the search field appears only above 20 rows.
 */

let mockDb: LocalDb;
jest.mock('../../local-db/database-context', () => ({ useDatabase: () => ({ database: { db: mockDb } }) }));
jest.mock('drizzle-orm/expo-sqlite', () =>
  jest.requireActual<{ liveQueryModule: () => object }>('../../test/live-query').liveQueryModule(),
);
jest.mock('react-native-safe-area-context', () => ({
  useSafeAreaInsets: () => ({ top: 0, bottom: 0, left: 0, right: 0 }),
}));
jest.mock('expo-router', () => ({ Stack: { Screen: () => null } }));
jest.mock('../../sync/SyncPill', () => ({ SyncPill: () => null }));
jest.mock('../../sync/SyncProvider', () => ({
  useSync: () => ({ lastSyncAt: '2026-07-12T05:20:00.000Z', online: true }),
}));

let test: TestDatabase;
let camp: LocalCamp;

beforeEach(async () => {
  test = await openTestDatabase();
  mockDb = test.db;
  camp = seedCamp(test.db, { startsOn: '2026-07-12', endsOn: '2026-07-25' });
  jest.useFakeTimers({ now: new Date('2026-07-12T08:00:00+02:00') });
});
afterEach(() => {
  jest.useRealTimers();
  test.close();
});

function declare(childId: string, date: string) {
  test.db
    .insert(parentSubmissions)
    .values({
      id: testId(),
      campId: camp.id,
      childId,
      parentLinkId: testId(),
      kind: 'declaration',
      schemaVersion: 1,
      payload: '{}',
      declarationDate: date,
      submittedAt: `${date}T18:00:00.000Z`,
    })
    .run();
}

function seedBoard(total: number, valid: number, early: number) {
  for (let i = 0; i < total; i += 1) {
    const child = seedChild(test.db, camp.id, { firstName: `Dítě${i}`, lastName: 'Novák' });
    if (i < valid) declare(child.id, '2026-07-11');
    else if (i < valid + early) declare(child.id, '2026-07-09');
  }
}

describe('QA Tabule odjezdu — rendered counts equal the listed rows', () => {
  it('missing / too early / valid: big numbers, group headers and rows agree; valid collapsed', async () => {
    seedBoard(6, 3, 1);
    await render(<DepartureScreen camp={camp} />);
    expect(screen.getByLabelText('2 chybí, 1 příliš brzy, 3 platných z 6')).toBeTruthy();
    expect(screen.getByText('Chybí · 2')).toBeTruthy();
    expect(screen.getByText('Příliš brzy · 1')).toBeTruthy();
    expect(screen.getByText('Platná · 3 ▾')).toBeTruthy();
    // Valid rows are collapsed: only missing + too early names are listed.
    expect(screen.getAllByText(/^Dítě\d Novák$/)).toHaveLength(3);
    await fireEvent.press(screen.getByText('Platná · 3 ▾'));
    expect(screen.getAllByText(/^Dítě\d Novák$/)).toHaveLength(6);
  });

  it('20 rows: no search field; 21 rows: the field filters and the empty result says so', async () => {
    seedBoard(20, 0, 0);
    const first = await render(<DepartureScreen camp={camp} />);
    expect(screen.queryByLabelText('Hledat dítě')).toBeNull();
    await first.unmount();
    seedChild(test.db, camp.id, { firstName: 'Adéla', lastName: 'Šťastná' });
    await render(<DepartureScreen camp={camp} />);
    await fireEvent.changeText(screen.getByLabelText('Hledat dítě'), 'stastna');
    expect(screen.getAllByText(/Novák|Šťastná/)).toHaveLength(1);
    expect(screen.getByText('Chybí · 1')).toBeTruthy();
    await fireEvent.changeText(screen.getByLabelText('Hledat dítě'), 'nikdo');
    expect(screen.getByText('Nikdo takový na tabuli není.')).toBeTruthy();
  });

  it('all valid: *n / n · Všechna prohlášení jsou platná.*', async () => {
    seedBoard(4, 4, 0);
    await render(<DepartureScreen camp={camp} />);
    expect(screen.getByText('4 / 4 · Všechna prohlášení jsou platná.')).toBeTruthy();
  });

  it('no children: the empty board copy', async () => {
    await render(<DepartureScreen camp={camp} />);
    expect(
      screen.getByText('Na tabuli zatím nikdo není. Přidejte děti a pošlete rodičům odkazy.'),
    ).toBeTruthy();
  });
});
