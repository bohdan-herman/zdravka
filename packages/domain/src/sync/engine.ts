import type { Mutation, MutationResult, PullResponse, PushRequest, PushResponse } from '@zdravka/contracts';

/** Most mutations per push (the server accepts 100). */
export const PUSH_BATCH = 100;

/** A local write waiting for the server, in creation order. */
export type OutboxItem = { mutationId: string; mutation: Mutation };

/** The server answered with an error status (`code` is the stable API code, if any). */
export class SyncHttpError extends Error {
  override readonly name = 'SyncHttpError';
  constructor(
    readonly status: number,
    readonly code: string | null,
  ) {
    super(`sync request failed with ${status}`);
  }
}

export type SyncTransport = {
  push(request: PushRequest): Promise<PushResponse>;
  pull(position: { campId: string; cursor: number; epoch: number }): Promise<PullResponse>;
};

/**
 * The device side of the protocol, implemented over SQLite on the phone and
 * in memory in tests. Each method is one local transaction.
 */
export type SyncStore = {
  cursor(campId: string): Promise<{ cursor: number; epoch: number }>;
  outboxBatch(campId: string, limit: number): Promise<OutboxItem[]>;
  /** Removes settled items; conflicts and rejections become *Sync problems* (never dropped). */
  applyPushResults(
    campId: string,
    items: readonly OutboxItem[],
    results: readonly MutationResult[],
  ): Promise<void>;
  /** Applies a page and moves the cursor; rows with pending outbox items are not overwritten. */
  applyPullPage(campId: string, page: PullResponse): Promise<void>;
  /** After a role change: forget the camp's synced rows and pull again from 0. */
  resetForResync(campId: string): Promise<void>;
  /** Revoked or purged: everything of the camp leaves the device. */
  wipeCamp(campId: string): Promise<void>;
};

export type SyncOutcome = { status: 'synced'; serverTime: string } | { status: 'removed' };

const RESYNC_LIMIT = 2;

/**
 * One sync of a camp (ADR-0008): push the whole outbox in batches, then pull
 * until the server has nothing more. Network errors and 5xx propagate to the
 * caller, which retries with backoff; nothing local is lost.
 * - 403 / 410: the membership or the camp is gone → wipe the camp.
 * - 409 resync: the membership changed → forget synced rows, pull from 0.
 */
export async function syncCamp(
  store: SyncStore,
  transport: SyncTransport,
  campId: string,
  deviceId: string,
): Promise<SyncOutcome> {
  try {
    for (;;) {
      const items = await store.outboxBatch(campId, PUSH_BATCH);
      if (items.length === 0) break;
      const { results } = await transport.push({
        campId,
        deviceId,
        mutations: items.map((item) => item.mutation),
      });
      await store.applyPushResults(campId, items, results);
    }
    for (let resyncs = 0; ;) {
      try {
        return await pullAll(store, transport, campId);
      } catch (error) {
        if (!(error instanceof SyncHttpError && error.status === 409 && error.code === 'resync')) throw error;
        if (++resyncs > RESYNC_LIMIT) throw error;
        await store.resetForResync(campId);
      }
    }
  } catch (error) {
    if (error instanceof SyncHttpError && (error.status === 403 || error.status === 410)) {
      await store.wipeCamp(campId);
      return { status: 'removed' };
    }
    throw error;
  }
}

async function pullAll(store: SyncStore, transport: SyncTransport, campId: string): Promise<SyncOutcome> {
  for (;;) {
    const { cursor, epoch } = await store.cursor(campId);
    const page = await transport.pull({ campId, cursor, epoch });
    await store.applyPullPage(campId, page);
    if (!page.hasMore) return { status: 'synced', serverTime: page.serverTime };
  }
}

/**
 * Version bookkeeping for single-writer rows edited offline: the server bumps
 * `version` by one per applied edit, so the device predicts it. An edit is
 * based on the version it last saw (`null` for a new row).
 */
export function nextEdit(localVersion: number | null): { baseVersion: number | null; version: number } {
  return { baseVersion: localVersion, version: (localVersion ?? 0) + 1 };
}

export type RowEntity = 'child' | 'medication_plan' | 'dose_event' | 'diary_entry' | 'submission_review';

/** The local row a mutation writes; the rebase rule protects it until the push settles. */
export function mutationRow(mutation: Mutation): { entity: RowEntity; id: string } {
  switch (mutation.type) {
    case 'child.upsert':
      return { entity: 'child', id: mutation.child.id };
    case 'plan.upsert':
      return { entity: 'medication_plan', id: mutation.plan.id };
    case 'dose.record':
      return { entity: 'dose_event', id: mutation.dose.id };
    case 'diary.append':
      return { entity: 'diary_entry', id: mutation.entry.id };
    case 'review.append':
      return { entity: 'submission_review', id: mutation.review.id };
  }
}

/**
 * What a settled push result means for the local copy:
 * - `drop`: the outbox item is done;
 * - `replace`: a stale edit; show the server's row, keep the edit as a problem;
 * - `remove`: the server never had this row (rejected append or new row);
 * - `refetch`: a rejected edit of an existing row; pull it again from 0.
 */
export type ResultAction = { kind: 'drop' } | { kind: 'replace' } | { kind: 'remove' } | { kind: 'refetch' };

export function resultAction(mutation: Mutation, result: MutationResult): ResultAction {
  if (result.status === 'applied' || result.status === 'duplicate') return { kind: 'drop' };
  if (result.status === 'conflict') return { kind: 'replace' };
  const editOfExistingRow =
    (mutation.type === 'child.upsert' || mutation.type === 'plan.upsert') && mutation.baseVersion !== null;
  return editOfExistingRow ? { kind: 'refetch' } : { kind: 'remove' };
}
