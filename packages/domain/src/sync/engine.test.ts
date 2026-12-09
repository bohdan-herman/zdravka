import type { Change, Mutation, MutationResult, PullResponse, PushRequest } from '@zdravka/contracts';
import { describe, expect, it } from 'vitest';
import { nextEdit, PUSH_BATCH, resultAction, syncCamp, SyncHttpError, type SyncTransport } from './engine.ts';
import { MemorySyncStore } from './memory-store.ts';

const CAMP = '0193f0a0-0000-7000-8000-0000000000c1';
const DEVICE = '0193f0a0-0000-7000-8000-0000000000d1';
const NOW = '2026-07-15T08:00:00.000Z';
let counter = 0;
const id = () => `0193f0a0-0000-7000-8000-${String(++counter).padStart(12, '0')}`;

function child(childId: string, firstName = 'Tomáš') {
  return {
    id: childId,
    campId: CAMP,
    firstName,
    lastName: 'Novák',
    birthDate: '2016-05-03',
    groupName: null,
    guardianName: null,
    guardianPhone: null,
    insurerCode: null,
    allergies: '',
    chronicConditions: '',
    notes: '',
    departedAt: null,
  };
}

function childMutation(childId: string, baseVersion: number | null, firstName?: string): Mutation {
  return { type: 'child.upsert', mutationId: id(), baseVersion, child: child(childId, firstName) };
}

function page(changes: Change[], nextCursor: number, hasMore = false): PullResponse {
  return { changes, nextCursor, hasMore, epoch: 0, role: 'medic', userId: id(), serverTime: NOW };
}

type FakeServer = SyncTransport & { pushes: PushRequest[] };

function server(options: {
  answer?: (m: Mutation) => MutationResult;
  pages?: PullResponse[];
  pullError?: SyncHttpError;
}): FakeServer {
  const pushes: PushRequest[] = [];
  const pages = [...(options.pages ?? [page([], 0)])];
  let pullError = options.pullError;
  return {
    pushes,
    async push(request) {
      pushes.push(request);
      const answer = options.answer ?? ((m) => ({ mutationId: m.mutationId, status: 'applied', version: 1 }));
      return { results: request.mutations.map(answer), serverTime: NOW };
    },
    async pull() {
      if (pullError) {
        const error = pullError;
        pullError = undefined;
        throw error;
      }
      return pages.shift() ?? page([], 0);
    },
  };
}

describe('syncCamp', () => {
  it('pushes the outbox in batches of 100, in order, then pulls every page', async () => {
    const store = new MemorySyncStore();
    const mutations = Array.from({ length: PUSH_BATCH + 1 }, () => childMutation(id(), null));
    for (const m of mutations) store.write(CAMP, m, {});
    const childRow = { ...child(id()), version: 1 };
    const fake = server({
      pages: [
        page([{ seq: 1, entity: 'child', op: 'upsert', rowId: childRow.id, data: childRow }], 1, true),
        page([], 1),
      ],
    });

    await expect(syncCamp(store, fake, CAMP, DEVICE)).resolves.toEqual({ status: 'synced', serverTime: NOW });

    expect(fake.pushes.map((p) => p.mutations.length)).toEqual([PUSH_BATCH, 1]);
    expect(fake.pushes.flatMap((p) => p.mutations)).toEqual(mutations);
    expect(store.outbox(CAMP)).toEqual([]);
    expect(store.rows(CAMP, 'child').get(childRow.id)).toEqual(childRow);
    await expect(store.cursor(CAMP)).resolves.toEqual({ cursor: 1, epoch: 0 });
  });

  it('keeps a pending local edit when the server row arrives first (rebase rule)', async () => {
    const store = new MemorySyncStore();
    const childId = id();
    const local = { ...child(childId, 'Místní'), version: 2 };
    store.write(CAMP, childMutation(childId, 1, 'Místní'), local);
    const remote = { ...child(childId, 'Ze serveru'), version: 2 };
    await store.applyPullPage(
      CAMP,
      page([{ seq: 5, entity: 'child', op: 'upsert', rowId: childId, data: remote }], 5),
    );

    expect(store.rows(CAMP, 'child').get(childId)).toEqual(local);
  });

  it('turns a stale edit into a problem and shows the server row', async () => {
    const store = new MemorySyncStore();
    const childId = id();
    const m = childMutation(childId, 1, 'Moje úprava');
    store.write(CAMP, m, { ...child(childId, 'Moje úprava'), version: 2 });
    const current = { ...child(childId, 'Jiná úprava'), version: 3 };
    await syncCamp(
      store,
      server({
        answer: () => ({
          mutationId: m.mutationId,
          status: 'conflict',
          current: { entity: 'child', data: current },
        }),
      }),
      CAMP,
      DEVICE,
    );

    expect(store.rows(CAMP, 'child').get(childId)).toEqual(current);
    expect(store.problems(CAMP)).toEqual([
      { mutationId: m.mutationId, mutation: m, status: 'conflict', code: null },
    ]);
  });

  it('removes a rejected new row but keeps it as a problem', async () => {
    const store = new MemorySyncStore();
    const m = childMutation(id(), null);
    store.write(CAMP, m, {});
    await syncCamp(
      store,
      server({ answer: () => ({ mutationId: m.mutationId, status: 'rejected', code: 'forbidden' }) }),
      CAMP,
      DEVICE,
    );

    expect(store.rows(CAMP, 'child').size).toBe(0);
    expect(store.problems(CAMP)[0]).toMatchObject({ status: 'rejected', code: 'forbidden' });
  });

  it('wipes the camp when the membership is revoked (403)', async () => {
    const store = new MemorySyncStore();
    store.write(CAMP, childMutation(id(), null), {});
    const fake: SyncTransport = {
      push: () => Promise.reject(new SyncHttpError(403, 'forbidden')),
      pull: () => Promise.reject(new SyncHttpError(403, 'forbidden')),
    };
    await expect(syncCamp(store, fake, CAMP, DEVICE)).resolves.toEqual({ status: 'removed' });
    expect(store.has(CAMP)).toBe(false);
  });

  it('forgets synced rows and pulls from 0 after a role change (409 resync)', async () => {
    const store = new MemorySyncStore();
    const childRow = { ...child(id()), version: 1 };
    await store.applyPullPage(
      CAMP,
      page([{ seq: 1, entity: 'child', op: 'upsert', rowId: childRow.id, data: childRow }], 1),
    );
    const fake = server({ pullError: new SyncHttpError(409, 'resync'), pages: [page([], 7)] });

    await syncCamp(store, fake, CAMP, DEVICE);
    expect(store.rows(CAMP, 'child').size).toBe(0);
    await expect(store.cursor(CAMP)).resolves.toEqual({ cursor: 7, epoch: 0 });
  });

  it('lets network errors through, keeping the outbox for the retry', async () => {
    const store = new MemorySyncStore();
    store.write(CAMP, childMutation(id(), null), {});
    const fake: SyncTransport = {
      push: () => Promise.reject(new Error('offline')),
      pull: () => Promise.reject(new Error('offline')),
    };
    await expect(syncCamp(store, fake, CAMP, DEVICE)).rejects.toThrow('offline');
    expect(store.outbox(CAMP)).toHaveLength(1);
  });
});

describe('nextEdit and resultAction', () => {
  it('predicts the version the server will assign', () => {
    expect(nextEdit(null)).toEqual({ baseVersion: null, version: 1 });
    expect(nextEdit(3)).toEqual({ baseVersion: 3, version: 4 });
  });

  it('refetches a rejected edit of an existing row instead of deleting it', () => {
    const edit = childMutation(id(), 2);
    expect(
      resultAction(edit, { mutationId: edit.mutationId, status: 'rejected', code: 'forbidden' }),
    ).toEqual({ kind: 'refetch' });
  });
});
