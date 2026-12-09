import { afterEach, beforeEach, describe, expect, it, jest } from '@jest/globals';
import { act, renderHook } from '@testing-library/react-native';
import type { LocalCamp } from '../../local-db/camps-repo';
import type { LocalDb } from '../../local-db/open-database';
import { childDocuments } from '../../local-db/schema';
import {
  openTestDatabase,
  seedCamp,
  seedChild,
  seedDose,
  seedEntry,
  seedPlan,
  testId,
  type TestDatabase,
} from '../../test/local-db';
import { appendDiaryEntry } from '../diary/diary-repo';
import { useChildDocuments } from '../documents/useChildDocuments';
import { recordDose } from '../today/dose-repo';
import { useBodyPins } from './ChildBody';
import { TIMELINE_PAGE, type TimelineEntry } from './timeline';
import { useTimeline } from './useTimeline';

/**
 * QA (docs/qa/crud-and-filters.md): *Karta dítěte* (A8) from the real local
 * database — the *Deník* timeline (corrections, doses, undo, paging) and the
 * segment counts *Tělo · n* / *Dokumenty · n* against what each segment lists.
 */

let mockDb: LocalDb;
jest.mock('../../local-db/database-context', () => ({ useDatabase: () => ({ database: { db: mockDb } }) }));
jest.mock('drizzle-orm/expo-sqlite', () =>
  jest.requireActual<{ liveQueryModule: () => object }>('../../test/live-query').liveQueryModule(),
);
jest.mock('expo-crypto', () =>
  jest.requireActual<{ cryptoModule: () => object }>('../../test/live-query').cryptoModule(),
);
// ChildBody draws the body map; its animation libraries are stubbed as in the body-map tests.
jest.mock('react-native-reanimated', () => jest.requireActual('../../test/reanimated'));
jest.mock('react-native-gesture-handler', () => ({
  GestureDetector: ({ children }: { children: unknown }) => children,
  usePanGesture: () => ({}),
  useTapGesture: () => ({}),
  useExclusiveGestures: () => ({}),
}));
jest.mock('react-native-worklets', () => ({ scheduleOnRN: (fn: () => void) => fn() }));

let test: TestDatabase;
let camp: LocalCamp;
let childId: string;

beforeEach(async () => {
  test = await openTestDatabase();
  mockDb = test.db;
  camp = seedCamp(test.db);
  childId = seedChild(test.db, camp.id).id;
  jest.useFakeTimers({ now: new Date('2026-07-15T12:00:00+02:00') });
});
afterEach(() => {
  jest.useRealTimers();
  test.close();
});

const entries = (items: readonly { type: string }[]) =>
  items.filter((i): i is TimelineEntry => i.type === 'entry');
const point = { bodyView: 'front' as const, bodyX: 0.4, bodyY: 0.8, bodyRegion: 'knee_l' };

describe('QA Karta dítěte — Deník timeline (US-11, US-12)', () => {
  it('a new child: an empty timeline (first-run empty state)', async () => {
    const { result } = await renderHook(() => useTimeline(camp, childId));
    expect(result.current.items).toEqual([]);
    expect(result.current.hasMore).toBe(false);
  });

  it('a correction appended on this phone: the original stays, struck through with the correction time', async () => {
    const original = seedEntry(test.db, camp.id, childId, {
      occurredAt: '2026-07-15T12:20:00.000Z',
      recordedAt: '2026-07-15T12:21:00.000Z',
      summary: 'Odřené pravé koleno',
    });
    appendDiaryEntry(test.db, {
      id: testId(),
      campId: camp.id,
      childId,
      kind: 'injury',
      occurredAt: '2026-07-15T12:20:00.000Z',
      recordedAt: '2026-07-15T12:26:00.000Z',
      summary: 'Odřený pravý loket',
      details: null,
      supersedesId: original.id,
      parentVisible: true,
      bodyPoint: null,
      data: { treatment: '' },
    });
    const { result } = await renderHook(() => useTimeline(camp, childId));
    const list = entries(result.current.items);
    expect(list).toHaveLength(2);
    const old = list.find((e) => e.id === original.id);
    const fix = list.find((e) => e.id !== original.id);
    expect(old).toMatchObject({ correctedAt: '14:26', correctAs: null });
    expect(fix).toMatchObject({ title: 'Úraz · Odřený pravý loket', correctedAt: null, pending: true });
  });

  it('doses: only the latest record per slot; undone and *není tu* are not listed', async () => {
    const plan = seedPlan(test.db, camp.id, childId, { scheduleTimes: ['07:30', '19:30'] }) as {
      id: string;
      campId: string;
      childId: string;
    };
    const morning = '2026-07-15T05:30:00.000Z';
    const evening = '2026-07-14T17:30:00.000Z';
    const night = '2026-07-14T19:00:00.000Z';
    seedDose(test.db, plan, { slotAt: evening, status: 'given', recordedAt: '2026-07-14T17:32:00.000Z' });
    // This phone gives the morning dose and taps *Zpět*: an undo cancels its own phone's record.
    const morningDose = { campId: camp.id, childId, planId: plan.id, slotAt: morning, note: null };
    recordDose(test.db, { ...morningDose, status: 'given' }, new Date('2026-07-15T05:31:00.000Z'));
    recordDose(test.db, { ...morningDose, status: 'undone' }, new Date('2026-07-15T05:31:30.000Z'));
    seedDose(test.db, plan, { slotAt: night, status: 'absent', recordedAt: '2026-07-14T19:01:00.000Z' });
    const { result } = await renderHook(() => useTimeline(camp, childId));
    const titles = result.current.items.map((i) => (i.type === 'day' ? `# ${i.title}` : i.title));
    expect(titles).toEqual(['# Úterý 14. 7.', 'Podáno · Zyrtec 10 mg']);
  });

  it('entries and doses are newest first under camp-day headers (Dnes first)', async () => {
    const plan = seedPlan(test.db, camp.id, childId) as { id: string; campId: string; childId: string };
    seedEntry(test.db, camp.id, childId, { occurredAt: '2026-07-15T05:44:00.000Z', summary: 'Ranní' });
    seedEntry(test.db, camp.id, childId, { occurredAt: '2026-07-13T12:00:00.000Z', summary: 'Pondělní' });
    seedDose(test.db, plan, { slotAt: '2026-07-14T05:30:00.000Z', recordedAt: '2026-07-14T05:35:00.000Z' });
    seedEntry(test.db, camp.id, childId, { occurredAt: '2026-07-14T21:30:00.000Z', summary: 'Noc' }); // 23:30 local
    const { result } = await renderHook(() => useTimeline(camp, childId));
    const titles = result.current.items.map((i) => (i.type === 'day' ? `# ${i.title}` : i.title));
    expect(titles).toEqual([
      '# Dnes',
      'Úraz · Ranní',
      '# Úterý 14. 7.',
      'Úraz · Noc',
      'Podáno · Zyrtec 10 mg',
      '# Pondělí 13. 7.',
      'Úraz · Pondělní',
    ]);
  });

  it('another child’s entries never show', async () => {
    const other = seedChild(test.db, camp.id, { firstName: 'Jiný' });
    seedEntry(test.db, camp.id, other.id);
    const { result } = await renderHook(() => useTimeline(camp, childId));
    expect(result.current.items).toEqual([]);
  });

  it(`paging: ${TIMELINE_PAGE} first, the rest on loadMore; every entry once`, async () => {
    for (let i = 0; i < 120; i += 1) {
      seedEntry(test.db, camp.id, childId, {
        occurredAt: new Date(Date.UTC(2026, 6, 12, 8, i)).toISOString(),
        summary: `Záznam ${i}`,
      });
    }
    const { result } = await renderHook(() => useTimeline(camp, childId));
    expect(result.current.entries).toHaveLength(TIMELINE_PAGE);
    expect(result.current.hasMore).toBe(true);
    await act(async () => result.current.loadMore());
    await act(async () => result.current.loadMore());
    await act(async () => result.current.loadMore());
    expect(result.current.entries).toHaveLength(120);
    expect(new Set(result.current.entries.map((e) => e.id)).size).toBe(120);
    expect(result.current.hasMore).toBe(false);
    expect(entries(result.current.items)).toHaveLength(120);
  });
});

describe('QA Karta dítěte — Tělo · n equals the pins listed', () => {
  it('only entries with a place count; a moved pin is counted once at its corrected place', async () => {
    const injury = seedEntry(test.db, camp.id, childId, { ...point, occurredAt: '2026-07-14T10:00:00.000Z' });
    seedEntry(test.db, camp.id, childId, {
      kind: 'tick',
      ...point,
      bodyRegion: 'armpit_r',
      occurredAt: '2026-07-15T05:44:00.000Z',
      data: JSON.stringify({ removedWhole: true }),
    });
    seedEntry(test.db, camp.id, childId, { kind: 'illness', occurredAt: '2026-07-15T06:00:00.000Z' });
    seedEntry(test.db, camp.id, childId, {
      ...point,
      bodyRegion: 'elbow_r',
      supersedesId: injury.id,
      occurredAt: '2026-07-14T10:00:00.000Z',
      recordedAt: '2026-07-15T08:00:00.000Z',
    });
    const { result } = await renderHook(() => useBodyPins(childId));
    expect(result.current.map((p) => [p.pin.number, p.pin.point.region])).toEqual([
      [1, 'elbow_r'],
      [2, 'armpit_r'],
    ]);
  });

  // QA-MOB-3: a correction that removes the place keeps the old pin — the pin query only reads
  // entries with a place, so it never sees the correction that superseded the original.
  it.failing('a correction without a place removes the pin (Tělo · 0)', async () => {
    const injury = seedEntry(test.db, camp.id, childId, { ...point });
    seedEntry(test.db, camp.id, childId, {
      supersedesId: injury.id,
      summary: 'Odřenina, místo neuvedeno',
      recordedAt: '2026-07-15T13:00:00.000Z',
    });
    const { result } = await renderHook(() => useBodyPins(childId));
    expect(result.current).toHaveLength(0);
  });
});

describe('QA Karta dítěte — Dokumenty · n equals the documents listed', () => {
  function doc(child: string, overrides: Partial<typeof childDocuments.$inferInsert> = {}) {
    const id = testId();
    test.db
      .insert(childDocuments)
      .values({
        id,
        campId: camp.id,
        childId: child,
        kind: 'health_certificate',
        status: 'stored',
        contentType: 'image/jpeg',
        byteSize: 1000,
        sha256: 'a'.repeat(64),
        fromParent: true,
        sourceSubmissionId: null,
        storedAt: '2026-07-10T00:00:00.000Z',
        deletedAt: null,
        createdAt: '2026-07-10T00:00:00.000Z',
        version: 1,
        ...overrides,
      })
      .run();
    return id;
  }

  it('deleted and other children’s documents are left out; newest first', async () => {
    const older = doc(childId, { createdAt: '2026-07-09T00:00:00.000Z' });
    const newer = doc(childId, {
      createdAt: '2026-07-11T00:00:00.000Z',
      fromParent: false,
      status: 'pending_upload',
    });
    doc(childId, { deletedAt: '2026-07-12T00:00:00.000Z' });
    const other = seedChild(test.db, camp.id, { firstName: 'Jiný' });
    doc(other.id);
    const { result } = await renderHook(() => useChildDocuments(childId));
    expect(result.current.documents.map((d) => d.id)).toEqual([newer, older]);
  });

  it('a leader’s card asks for no child (`useChildDocuments("")`) and gets nothing', async () => {
    doc(childId);
    const { result } = await renderHook(() => useChildDocuments(''));
    expect(result.current.documents).toEqual([]);
  });
});
