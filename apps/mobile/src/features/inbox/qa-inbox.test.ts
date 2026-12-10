import { afterEach, beforeEach, describe, expect, it, jest } from '@jest/globals';
import { renderHook } from '@testing-library/react-native';
import type { LocalCamp } from '../../local-db/camps-repo';
import type { LocalDb } from '../../local-db/open-database';
import { parentLinks, parentSubmissions, submissionReviews } from '../../local-db/schema';
import { nth, openTestDatabase, seedCamp, seedChild, testId, type TestDatabase } from '../../test/local-db';
import { boardCounts } from './BoardSummary';
import { searchBoard } from './departure';
import { filterItems, tabBadgeText, type InboxFilter } from './inbox';
import { appendReview } from './inbox-repo';
import { visibleItems, withStaged } from './triage';
import { useInbox } from './useInbox';

/**
 * QA (docs/qa/crud-and-filters.md): *Došlé* (A11) and *Tabule odjezdu* (A12)
 * from the real local database through `useInbox`: the filters
 * Nepřečtené / Vše / Označené, their counts, the tab badge and the board.
 */

let mockDb: LocalDb;
jest.mock('../../local-db/database-context', () => ({ useDatabase: () => ({ database: { db: mockDb } }) }));
jest.mock('drizzle-orm/expo-sqlite', () =>
  jest.requireActual<{ liveQueryModule: () => object }>('../../test/live-query').liveQueryModule(),
);
jest.mock('expo-crypto', () =>
  jest.requireActual<{ cryptoModule: () => object }>('../../test/live-query').cryptoModule(),
);

const START = '2026-07-12';
let test: TestDatabase;
let camp: LocalCamp;

beforeEach(async () => {
  test = await openTestDatabase();
  mockDb = test.db;
  camp = seedCamp(test.db, { startsOn: START, endsOn: '2026-07-25' });
});
afterEach(() => {
  jest.useRealTimers();
  test.close();
});

/** The inbox on a camp-local day (noon in Prague). */
async function inbox(day: string) {
  jest.useFakeTimers({ now: new Date(`${day}T12:00:00+02:00`) });
  const { result } = await renderHook(() => useInbox(camp));
  return result.current;
}

const QUESTIONNAIRE = {
  schemaVersion: 1,
  guardian: { name: 'Petra Nováková', phone: '+420777123456' },
  insurerCode: '111',
  allergies: '',
  conditions: '',
  medicines: [],
  documentIds: [],
};

function submit(
  childId: string,
  kind: 'questionnaire' | 'declaration',
  submittedAt: string,
  declarationDate: string | null = null,
  campId = camp.id,
) {
  const id = testId();
  test.db
    .insert(parentSubmissions)
    .values({
      id,
      campId,
      childId,
      parentLinkId: testId(),
      kind,
      schemaVersion: 1,
      payload: JSON.stringify(
        kind === 'declaration'
          ? {
              schemaVersion: 1,
              declarationDate,
              signerName: 'Lenka Šťastná',
              statements: { noSymptoms: true, noQuarantine: true, noKnownContact: true },
              signature: { method: 'typed' },
            }
          : QUESTIONNAIRE,
      ),
      declarationDate,
      submittedAt,
    })
    .run();
  return id;
}

/** A review synced from another phone, at a given time. */
function review(submissionId: string, outcome: 'accepted' | 'dismissed' | 'flagged', recordedAt: string) {
  test.db
    .insert(submissionReviews)
    .values({
      id: testId(),
      campId: camp.id,
      submissionId,
      outcome,
      note: null,
      reviewedById: null,
      reviewedByName: 'Tereza',
      deviceId: 'other-phone',
      recordedAt,
      receivedAt: recordedAt,
    })
    .run();
}

const FILTERS: InboxFilter[] = ['unread', 'all', 'flagged'];

describe('QA Došlé — filters, counts and the tab badge (A11)', () => {
  it('0 submissions: every filter empty, no badge', async () => {
    seedChild(test.db, camp.id);
    const data = await inbox('2026-07-15');
    for (const f of FILTERS) expect(filterItems(data.items, f)).toEqual([]);
    expect(data.badge.count).toBe(0);
    expect(tabBadgeText(data.badge.count)).toBeNull();
  });

  it('each state lands in its filter; counts equal list lengths; newest first; the badge is the unread count', async () => {
    const a = seedChild(test.db, camp.id, { firstName: 'Adéla', lastName: 'Šťastná' });
    const b = seedChild(test.db, camp.id, { firstName: 'Tomáš', lastName: 'Novák' });
    const unread1 = submit(a.id, 'questionnaire', '2026-07-10T05:00:00.000Z');
    const accepted = submit(b.id, 'questionnaire', '2026-07-10T06:00:00.000Z');
    const flagged = submit(a.id, 'questionnaire', '2026-07-10T07:00:00.000Z');
    const dismissed = submit(b.id, 'questionnaire', '2026-07-10T08:00:00.000Z');
    const unread2 = submit(b.id, 'questionnaire', '2026-07-10T09:00:00.000Z');
    review(accepted, 'accepted', '2026-07-10T10:00:00.000Z');
    review(flagged, 'flagged', '2026-07-10T10:00:00.000Z');
    review(dismissed, 'dismissed', '2026-07-10T10:00:00.000Z');
    const data = await inbox('2026-07-15');
    expect(data.items.map((i) => i.id)).toEqual([unread2, dismissed, flagged, accepted, unread1]);
    expect(filterItems(data.items, 'unread').map((i) => i.id)).toEqual([unread2, unread1]);
    expect(filterItems(data.items, 'flagged').map((i) => i.id)).toEqual([flagged]);
    expect(filterItems(data.items, 'all')).toHaveLength(5);
    // The screen's segment labels count the same lists (InboxScreen: unread / flagged).
    const unread = data.items.filter((i) => i.state === 'unread').length;
    const flaggedCount = data.items.filter((i) => i.state === 'flagged').length;
    expect(unread).toBe(filterItems(data.items, 'unread').length);
    expect(flaggedCount).toBe(filterItems(data.items, 'flagged').length);
    expect(data.badge).toEqual({ count: 2, label: 'Došlé, 2 nepřečtené' });
  });

  it('the latest review decides: flagged then accepted leaves *Označené*', async () => {
    const a = seedChild(test.db, camp.id);
    const id = submit(a.id, 'questionnaire', '2026-07-10T05:00:00.000Z');
    review(id, 'flagged', '2026-07-10T06:00:00.000Z');
    review(id, 'accepted', '2026-07-10T07:00:00.000Z');
    const data = await inbox('2026-07-15');
    expect(filterItems(data.items, 'flagged')).toEqual([]);
    expect(data.items[0]?.state).toBe('accepted');
  });

  it('a review written on this phone (appendReview) moves the item out of Nepřečtené', async () => {
    const a = seedChild(test.db, camp.id);
    const id = submit(a.id, 'questionnaire', '2026-07-10T05:00:00.000Z');
    appendReview(test.db, camp.id, id, 'flagged');
    const data = await inbox('2026-07-15');
    expect(filterItems(data.items, 'unread')).toEqual([]);
    expect(filterItems(data.items, 'flagged').map((i) => i.id)).toEqual([id]);
    expect(data.badge.count).toBe(0);
  });

  it('a staged triage shows at once; the row stays in Nepřečtené until settled', async () => {
    const a = seedChild(test.db, camp.id);
    const id = submit(a.id, 'questionnaire', '2026-07-10T05:00:00.000Z');
    const data = await inbox('2026-07-15');
    const staged = new Map([[id, { outcome: 'flagged' as const, settled: false, failed: false }]]);
    const items = withStaged(data.items, staged);
    expect(visibleItems(items, 'unread', staged).map((i) => i.state)).toEqual(['flagged']);
    const settled = new Map([[id, { outcome: 'flagged' as const, settled: true, failed: false }]]);
    expect(visibleItems(withStaged(data.items, settled), 'unread', settled)).toEqual([]);
    expect(visibleItems(withStaged(data.items, settled), 'flagged', settled)).toHaveLength(1);
  });

  it('another camp’s and a removed child’s submissions are not listed nor counted', async () => {
    const a = seedChild(test.db, camp.id);
    const other = seedCamp(test.db);
    const stranger = seedChild(test.db, other.id);
    submit(a.id, 'questionnaire', '2026-07-10T05:00:00.000Z');
    submit(stranger.id, 'questionnaire', '2026-07-10T05:00:00.000Z', null, other.id);
    submit(testId(), 'questionnaire', '2026-07-10T05:00:00.000Z'); // child no longer on the device
    const data = await inbox('2026-07-15');
    expect(data.items).toHaveLength(1);
    expect(data.badge.count).toBe(1);
  });

  it('a parent who submits twice: both shown, the newer marks what it replaces', async () => {
    const a = seedChild(test.db, camp.id);
    submit(a.id, 'questionnaire', '2026-07-10T05:02:00.000Z');
    submit(a.id, 'questionnaire', '2026-07-10T07:38:00.000Z');
    const data = await inbox('2026-07-15');
    expect(data.items.map((i) => i.replacesAt)).toEqual(['2026-07-10T05:02:00.000Z', null]);
  });

  it('~1000 submissions: the unread filter, its label count and the badge agree', async () => {
    const kids = Array.from({ length: 50 }, (_, i) => seedChild(test.db, camp.id, { firstName: `Dítě${i}` }));
    for (let i = 0; i < 1000; i += 1) {
      const id = submit(
        kids[i % kids.length]?.id ?? '',
        'questionnaire',
        new Date(Date.UTC(2026, 6, 1, 0, i)).toISOString(),
      );
      if (i % 4 === 0) review(id, 'accepted', '2026-07-11T00:00:00.000Z');
      if (i % 10 === 1) review(id, 'flagged', '2026-07-11T00:00:00.000Z');
    }
    const data = await inbox('2026-07-15');
    const unread = filterItems(data.items, 'unread');
    expect(data.items).toHaveLength(1000);
    expect(unread).toHaveLength(650);
    expect(filterItems(data.items, 'flagged')).toHaveLength(100);
    expect(data.badge.count).toBe(unread.length);
    expect(tabBadgeText(data.badge.count)).toBe('99+');
  });
});

describe('QA Tabule odjezdu and the in-window badge (A12, US-17)', () => {
  function children(n: number) {
    return Array.from({ length: n }, (_, i) =>
      seedChild(test.db, camp.id, {
        firstName: i === 0 ? 'Adéla' : `Dítě${i}`,
        lastName: i === 0 ? 'Šťastná' : 'Novák',
        groupName: i % 2 === 0 ? 'Lišky' : 'Vydry',
      }),
    );
  }

  it('in the window the badge counts children without a valid declaration; = missing + too early rows', async () => {
    const kids = children(4);
    const [valid, early, dismissed] = [nth(kids, 0), nth(kids, 1), nth(kids, 3)];
    seedChild(test.db, camp.id, { firstName: 'Odjel', departedAt: '2026-07-11T08:00:00.000Z' });
    submit(valid.id, 'declaration', '2026-07-11T18:00:00.000Z', '2026-07-11');
    // A declaration dated before the window (the camp's start moved later after it was signed).
    submit(early.id, 'declaration', '2026-07-09T18:00:00.000Z', '2026-07-09');
    const gone = submit(dismissed.id, 'declaration', '2026-07-11T19:00:00.000Z', '2026-07-11');
    review(gone, 'dismissed', '2026-07-11T20:00:00.000Z');

    const data = await inbox('2026-07-12'); // departure day
    const counts = boardCounts(data.board);
    expect(data.board).toHaveLength(4); // the departed child is not on the board
    expect(data.board.map((r) => r.status)).toEqual(['missing', 'missing', 'too_early', 'valid']);
    expect(counts).toEqual({ missing: 2, too_early: 1, valid: 1 });
    expect(data.badge).toEqual({ count: 3, label: 'Došlé, 3 děti bez platného prohlášení' });
    expect(data.badge.count).toBe(counts.missing + counts.too_early);
  });

  it('the day before departure is in the window too; two days before is not (unread badge)', async () => {
    const a = nth(children(1), 0);
    submit(a.id, 'questionnaire', '2026-07-09T05:00:00.000Z');
    expect((await inbox('2026-07-11')).badge.label).toMatch(/bez platného prohlášení/);
    expect((await inbox('2026-07-10')).badge).toEqual({ count: 1, label: 'Došlé, 1 nepřečtená' });
    expect((await inbox('2026-07-13')).badge).toEqual({ count: 1, label: 'Došlé, 1 nepřečtená' });
  });

  it('a newer declaration replaces an older one for the board', async () => {
    const a = nth(children(1), 0);
    submit(a.id, 'declaration', '2026-07-09T05:00:00.000Z', '2026-07-09');
    submit(a.id, 'declaration', '2026-07-11T21:59:00.000Z', '2026-07-11'); // 23:59 the day before
    const data = await inbox('2026-07-12');
    expect(data.board.map((r) => [r.status, r.declarationDate])).toEqual([['valid', '2026-07-11']]);
  });

  it('0 children: an empty board and a zero badge in the window', async () => {
    const data = await inbox('2026-07-12');
    expect(data.board).toEqual([]);
    expect(data.badge.count).toBe(0);
  });

  it('search (shown above 20 rows) finds by name, full name and group without diacritics; groups keep their counts', async () => {
    children(25);
    const data = await inbox('2026-07-12');
    expect(data.board).toHaveLength(25);
    expect(searchBoard(data.board, 'stastna').map((r) => r.child.firstName)).toEqual(['Adéla']);
    expect(searchBoard(data.board, 'Adéla Šťastná')).toHaveLength(1);
    expect(searchBoard(data.board, 'LISKY')).toHaveLength(13);
    expect(searchBoard(data.board, 'nikdo')).toEqual([]);
    const missingRows = searchBoard(data.board, 'vydry').filter((r) => r.status === 'missing');
    expect(missingRows).toHaveLength(12);
  });

  it('links sent and opened count only active links (before the window line)', async () => {
    const kids = children(3);
    const [a, b, c] = [nth(kids, 0), nth(kids, 1), nth(kids, 2)];
    const link = (childId: string, lastUsedAt: string | null, revokedAt: string | null) =>
      test.db
        .insert(parentLinks)
        .values({
          id: testId(),
          campId: camp.id,
          childId,
          expiresAt: '2026-12-31T00:00:00.000Z',
          lastUsedAt,
          revokedAt,
          reportLockedAt: null,
          createdAt: '2026-07-01T00:00:00.000Z',
        })
        .run();
    link(a.id, '2026-07-02T00:00:00.000Z', null);
    link(b.id, null, null);
    link(c.id, '2026-07-02T00:00:00.000Z', '2026-07-03T00:00:00.000Z');
    expect((await inbox('2026-07-05')).links).toEqual({ sent: 2, opened: 1 });
  });
});
