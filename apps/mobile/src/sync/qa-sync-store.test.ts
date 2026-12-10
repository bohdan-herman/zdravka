import { afterEach, beforeEach, describe, expect, it, jest } from '@jest/globals';
import { ChildInput, type Change, type PullResponse } from '@zdravka/contracts';
import { syncCamp, SyncHttpError, type SyncTransport } from '@zdravka/domain';
import { eq, sql } from 'drizzle-orm';
import { saveChild } from '../features/children/children-repo';
import { CURRENT_CAMP_KEY, setCurrentCamp } from '../local-db/camps-repo';
import {
  childDocuments,
  children,
  diaryEntries,
  doseEvents,
  medicationPlans,
  outbox,
  settings,
  syncProblems,
} from '../local-db/schema';
import {
  openTestDatabase,
  seedCamp,
  seedChild,
  seedDose,
  seedEntry,
  seedPlan,
  testId,
  type TestDatabase,
} from '../test/local-db';
import { SqliteSyncStore } from './sqlite-store';

/**
 * QA (docs/qa/crud-and-filters.md): the device side of sync over the real
 * local schema — pull pages (upserts, deletes, the rebase rule), the 403/410
 * wipe and the resync — with a scripted transport (no network).
 */

jest.mock('expo-crypto', () =>
  jest.requireActual<{ cryptoModule: () => object }>('../test/live-query').cryptoModule(),
);

let test: TestDatabase;
beforeEach(async () => {
  test = await openTestDatabase();
});
afterEach(() => test.close());

const USER = '01900000-0000-7000-8000-ffffffffffff';
const page = (changes: Change[], nextCursor: number): PullResponse => ({
  changes,
  nextCursor,
  hasMore: false,
  epoch: 0,
  role: 'medic',
  userId: USER,
  serverTime: '2026-07-15T06:00:00.000Z',
});
const childInput = (campId: string, id: string, firstName: string): ChildInput => ({
  id,
  campId,
  firstName,
  lastName: 'Novák',
  birthDate: '2016-05-03',
  groupName: 'Vydry',
  guardianName: null,
  guardianPhone: null,
  insurerCode: null,
  allergies: '',
  chronicConditions: '',
  notes: '',
  departedAt: null,
});
const childDto = (campId: string, id: string, firstName: string, version = 1) => ({
  ...childInput(campId, id, firstName),
  version,
});
type CampTable =
  | typeof children
  | typeof doseEvents
  | typeof diaryEntries
  | typeof medicationPlans
  | typeof outbox
  | typeof syncProblems
  | typeof childDocuments;
const count = (table: CampTable, campId: string) =>
  test.db.get<{ n: number }>(sql`select count(*) as n from ${table} where camp_id = ${campId}`)?.n ?? 0;

describe('QA sync store — pull pages', () => {
  it('upserts, then deletes; moves the cursor and the last-sync time', async () => {
    const camp = seedCamp(test.db);
    const store = new SqliteSyncStore(test.db);
    const id = testId();
    await store.applyPullPage(
      camp.id,
      page([{ seq: 1, entity: 'child', op: 'upsert', rowId: id, data: childDto(camp.id, id, 'Ema') }], 1),
    );
    expect(
      test.db
        .select()
        .from(children)
        .all()
        .map((c) => c.firstName),
    ).toEqual(['Ema']);
    await store.applyPullPage(camp.id, page([{ seq: 2, entity: 'child', op: 'delete', rowId: id }], 2));
    expect(test.db.select().from(children).all()).toEqual([]);
    expect(await store.cursor(camp.id)).toEqual({ cursor: 2, epoch: 0 });
  });

  it('the rebase rule: a row with a pending local edit is not overwritten by an older server row', async () => {
    const camp = seedCamp(test.db);
    const store = new SqliteSyncStore(test.db);
    const id = testId();
    await store.applyPullPage(
      camp.id,
      page([{ seq: 1, entity: 'child', op: 'upsert', rowId: id, data: childDto(camp.id, id, 'Ema') }], 1),
    );
    const local = test.db.select().from(children).where(eq(children.id, id)).get();
    if (!local) throw new Error('missing');
    const { version, ...input } = local;
    saveChild(test.db, ChildInput.parse({ ...input, firstName: 'Emma' }), version);
    await store.applyPullPage(
      camp.id,
      page([{ seq: 2, entity: 'child', op: 'upsert', rowId: id, data: childDto(camp.id, id, 'Ema', 2) }], 2),
    );
    expect(test.db.select().from(children).where(eq(children.id, id)).get()?.firstName).toBe('Emma');
  });

  it('a document the server marks deleted leaves the child card list (deletedAt) and a delete change removes it', async () => {
    const camp = seedCamp(test.db);
    const child = seedChild(test.db, camp.id);
    const store = new SqliteSyncStore(test.db);
    const docId = testId();
    const doc = {
      id: docId,
      campId: camp.id,
      childId: child.id,
      kind: 'health_certificate',
      status: 'stored' as const,
      contentType: 'image/jpeg',
      byteSize: 10,
      sha256: 'a'.repeat(64),
      fromParent: true,
      sourceSubmissionId: null,
      storedAt: '2026-07-10T00:00:00.000Z',
      deletedAt: null,
      createdAt: '2026-07-10T00:00:00.000Z',
      version: 1,
    };
    await store.applyPullPage(
      camp.id,
      page([{ seq: 1, entity: 'child_document', op: 'upsert', rowId: docId, data: doc } as Change], 1),
    );
    expect(count(childDocuments, camp.id)).toBe(1);
    await store.applyPullPage(
      camp.id,
      page([{ seq: 2, entity: 'child_document', op: 'delete', rowId: docId }], 2),
    );
    expect(count(childDocuments, camp.id)).toBe(0);
  });
});

describe('QA sync store — wipe on 403 / 410 and after the camp', () => {
  function seedEverything(campId: string) {
    const child = seedChild(test.db, campId);
    const plan = seedPlan(test.db, campId, child.id) as { id: string; campId: string; childId: string };
    seedDose(test.db, plan);
    seedEntry(test.db, campId, child.id);
    saveChild(test.db, childInput(campId, testId(), 'Offline'), null);
  }

  it.each([403, 410])(
    'a %i on push or pull wipes the camp — rows, outbox, problems, current camp — and nothing of other camps',
    async (status) => {
      const gone = seedCamp(test.db);
      const kept = seedCamp(test.db);
      seedEverything(gone.id);
      seedEverything(kept.id);
      await setCurrentCamp(test.db, gone.id);
      test.db
        .insert(syncProblems)
        .values({
          mutationId: testId(),
          campId: gone.id,
          status: 'rejected',
          code: 'forbidden',
          payload: '{}',
          createdAt: 'x',
        })
        .run();
      const transport: SyncTransport = {
        push: () => Promise.reject(new SyncHttpError(status, null)),
        pull: () => Promise.reject(new SyncHttpError(status, null)),
      };
      const outcome = await syncCamp(new SqliteSyncStore(test.db), transport, gone.id, 'device');
      expect(outcome).toEqual({ status: 'removed' });
      for (const table of [children, medicationPlans, doseEvents, diaryEntries, outbox, syncProblems]) {
        expect(count(table, gone.id)).toBe(0);
      }
      expect(count(children, kept.id)).toBe(2);
      expect(count(outbox, kept.id)).toBe(1);
      expect(test.db.select().from(settings).where(eq(settings.key, CURRENT_CAMP_KEY)).all()).toEqual([]);
    },
  );

  it('a 500 never wipes anything', async () => {
    const camp = seedCamp(test.db);
    seedEverything(camp.id);
    const transport: SyncTransport = {
      push: () => Promise.reject(new SyncHttpError(500, null)),
      pull: () => Promise.reject(new SyncHttpError(500, null)),
    };
    await expect(syncCamp(new SqliteSyncStore(test.db), transport, camp.id, 'device')).rejects.toThrow();
    expect(count(children, camp.id)).toBe(2);
    expect(count(outbox, camp.id)).toBe(1);
  });

  it('a resync keeps photos taken here that are not uploaded yet, and forgets synced rows', async () => {
    const camp = seedCamp(test.db);
    const child = seedChild(test.db, camp.id);
    const base = {
      campId: camp.id,
      childId: child.id,
      kind: 'health_certificate',
      contentType: 'image/jpeg',
      byteSize: 1,
      sha256: 'a'.repeat(64),
      fromParent: false,
      sourceSubmissionId: null,
      storedAt: null,
      deletedAt: null,
      createdAt: '2026-07-10T00:00:00.000Z',
      version: 0,
    };
    const pendingId = testId();
    test.db
      .insert(childDocuments)
      .values({ ...base, id: pendingId, status: 'pending_upload' })
      .run();
    test.db
      .insert(childDocuments)
      .values({ ...base, id: testId(), status: 'stored' })
      .run();
    await new SqliteSyncStore(test.db).resetForResync(camp.id);
    expect(test.db.select({ id: childDocuments.id }).from(childDocuments).all()).toEqual([{ id: pendingId }]);
    expect(count(children, camp.id)).toBe(0);
  });
});
