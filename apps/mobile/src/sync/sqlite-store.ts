import { Mutation, type Change, type MutationResult, type PullResponse } from '@zdravka/contracts';
import { mutationRow, resultAction, type OutboxItem, type SyncStore } from '@zdravka/domain';
import { and, asc, eq, inArray, notInArray } from 'drizzle-orm';
import type { LocalDb } from '../local-db/open-database';
import {
  camps,
  childDocuments,
  children,
  documentBlobs,
  diaryEntries,
  doseEvents,
  medicationPlans,
  members,
  outbox,
  parentLinks,
  parentSubmissions,
  settings,
  submissionReviews,
  syncProblems,
} from '../local-db/schema';
import {
  childValues,
  diaryValues,
  documentValues,
  doseValues,
  memberValues,
  parentLinkValues,
  planValues,
  reviewValues,
  submissionValues,
} from './rows';

type Tx = Parameters<Parameters<LocalDb['transaction']>[0]>[0];

const ROW_TABLES = {
  child: children,
  medication_plan: medicationPlans,
  dose_event: doseEvents,
  diary_entry: diaryEntries,
  camp_member: members,
  parent_link: parentLinks,
  parent_submission: parentSubmissions,
  submission_review: submissionReviews,
  child_document: childDocuments,
} as const;

function upsertChange(tx: Tx, change: Extract<Change, { op: 'upsert' }>) {
  switch (change.entity) {
    case 'camp': {
      const { id, ...rest } = change.data;
      tx.update(camps).set(rest).where(eq(camps.id, id)).run();
      return;
    }
    case 'camp_member': {
      const values = memberValues(change.data);
      tx.insert(members).values(values).onConflictDoUpdate({ target: members.id, set: values }).run();
      return;
    }
    case 'child': {
      const values = childValues(change.data);
      tx.insert(children).values(values).onConflictDoUpdate({ target: children.id, set: values }).run();
      return;
    }
    case 'medication_plan': {
      const values = planValues(change.data);
      tx.insert(medicationPlans)
        .values(values)
        .onConflictDoUpdate({ target: medicationPlans.id, set: values })
        .run();
      return;
    }
    case 'dose_event': {
      const values = doseValues(change.data);
      tx.insert(doseEvents).values(values).onConflictDoUpdate({ target: doseEvents.id, set: values }).run();
      return;
    }
    case 'diary_entry': {
      const values = diaryValues(change.data);
      tx.insert(diaryEntries)
        .values(values)
        .onConflictDoUpdate({ target: diaryEntries.id, set: values })
        .run();
      return;
    }
    case 'parent_link': {
      const values = parentLinkValues(change.data);
      tx.insert(parentLinks).values(values).onConflictDoUpdate({ target: parentLinks.id, set: values }).run();
      return;
    }
    case 'parent_submission': {
      const values = submissionValues(change.data);
      tx.insert(parentSubmissions)
        .values(values)
        .onConflictDoUpdate({ target: parentSubmissions.id, set: values })
        .run();
      return;
    }
    case 'child_document': {
      const values = documentValues(change.data);
      tx.insert(childDocuments)
        .values(values)
        .onConflictDoUpdate({ target: childDocuments.id, set: values })
        .run();
      return;
    }
    case 'submission_review': {
      const values = reviewValues(change.data);
      tx.insert(submissionReviews)
        .values(values)
        .onConflictDoUpdate({ target: submissionReviews.id, set: values })
        .run();
      return;
    }
  }
}

function deleteRow(tx: Tx, entity: Change['entity'], rowId: string) {
  if (entity === 'camp') return; // a camp disappears through 403/410, not a change
  const table = ROW_TABLES[entity];
  tx.delete(table).where(eq(table.id, rowId)).run();
}

/**
 * Removes every synced row of a camp. A resync keeps photos taken here that
 * are not uploaded yet (they exist nowhere else); a wipe removes everything.
 */
function deleteCampRows(tx: Tx, campId: string, keepPendingUploads = false) {
  const pending = keepPendingUploads
    ? tx
        .select({ id: childDocuments.id })
        .from(childDocuments)
        .where(and(eq(childDocuments.campId, campId), eq(childDocuments.status, 'pending_upload')))
        .all()
        .map((row) => row.id)
    : [];
  for (const [entity, table] of Object.entries(ROW_TABLES)) {
    if (entity === 'child_document' && pending.length > 0) {
      tx.delete(childDocuments)
        .where(and(eq(childDocuments.campId, campId), notInArray(childDocuments.id, pending)))
        .run();
    } else {
      tx.delete(table).where(eq(table.campId, campId)).run();
    }
  }
  tx.delete(documentBlobs)
    .where(
      pending.length > 0
        ? and(eq(documentBlobs.campId, campId), notInArray(documentBlobs.id, pending))
        : eq(documentBlobs.campId, campId),
    )
    .run();
}

/**
 * The device side of ADR-0008 over SQLite. Every method is one SQLite
 * transaction, so a crash leaves either the old or the new state.
 */
export class SqliteSyncStore implements SyncStore {
  constructor(private readonly db: LocalDb) {}

  // expo-sqlite runs these synchronously; the interface is async for the engine.
  cursor(campId: string) {
    const row = this.db
      .select({ cursor: camps.cursor, epoch: camps.epoch })
      .from(camps)
      .where(eq(camps.id, campId))
      .get();
    return Promise.resolve(row ?? { cursor: 0, epoch: 0 });
  }

  outboxBatch(campId: string, limit: number): Promise<OutboxItem[]> {
    const rows = this.db
      .select({ mutationId: outbox.mutationId, payload: outbox.payload })
      .from(outbox)
      .where(eq(outbox.campId, campId))
      .orderBy(asc(outbox.seq))
      .limit(limit)
      .all();
    const items = rows.map((row) => ({
      mutationId: row.mutationId,
      mutation: Mutation.parse(JSON.parse(row.payload)),
    }));
    return Promise.resolve(items);
  }

  applyPushResults(campId: string, items: readonly OutboxItem[], results: readonly MutationResult[]) {
    const byId = new Map(results.map((result) => [result.mutationId, result]));
    const now = new Date().toISOString();
    this.db.transaction((tx) => {
      for (const item of items) {
        const result = byId.get(item.mutationId);
        if (!result) continue;
        tx.delete(outbox).where(eq(outbox.mutationId, item.mutationId)).run();
        const action = resultAction(item.mutation, result);
        if (action.kind === 'drop') continue;
        tx.insert(syncProblems)
          .values({
            mutationId: item.mutationId,
            campId,
            status: result.status === 'conflict' ? 'conflict' : 'rejected',
            code: result.status === 'rejected' ? result.code : null,
            payload: JSON.stringify(item.mutation),
            createdAt: now,
          })
          .onConflictDoNothing()
          .run();
        const row = mutationRow(item.mutation);
        if (action.kind === 'replace' && result.status === 'conflict') {
          const { current } = result;
          if (current.entity === 'child') {
            const values = childValues(current.data);
            tx.insert(children).values(values).onConflictDoUpdate({ target: children.id, set: values }).run();
          } else {
            const values = planValues(current.data);
            tx.insert(medicationPlans)
              .values(values)
              .onConflictDoUpdate({ target: medicationPlans.id, set: values })
              .run();
          }
        } else if (action.kind === 'remove') {
          deleteRow(tx, row.entity, row.id);
        } else if (action.kind === 'refetch') {
          tx.update(camps).set({ cursor: 0 }).where(eq(camps.id, campId)).run();
        }
      }
    });
    return Promise.resolve();
  }

  applyPullPage(campId: string, page: PullResponse) {
    this.db.transaction((tx) => {
      const pending = new Set(
        tx
          .select({ entity: outbox.rowEntity, id: outbox.rowId })
          .from(outbox)
          .where(eq(outbox.campId, campId))
          .all()
          .map((row) => `${row.entity}:${row.id}`),
      );
      for (const change of page.changes) {
        if (pending.has(`${change.entity}:${change.rowId}`)) continue; // rebase rule
        if (change.op === 'delete') deleteRow(tx, change.entity, change.rowId);
        else upsertChange(tx, change);
      }
      tx.update(camps)
        .set({
          cursor: page.nextCursor,
          epoch: page.epoch,
          role: page.role,
          userId: page.userId,
          ...(page.hasMore ? {} : { lastSyncAt: page.serverTime }),
        })
        .where(eq(camps.id, campId))
        .run();
    });
    return Promise.resolve();
  }

  resetForResync(campId: string) {
    this.db.transaction((tx) => {
      deleteCampRows(tx, campId, true);
      tx.update(camps).set({ cursor: 0, epoch: 0 }).where(eq(camps.id, campId)).run();
    });
    return Promise.resolve();
  }

  wipeCamp(campId: string) {
    this.db.transaction((tx) => {
      deleteCampRows(tx, campId);
      tx.delete(outbox).where(eq(outbox.campId, campId)).run();
      tx.delete(syncProblems).where(eq(syncProblems.campId, campId)).run();
      tx.delete(camps).where(eq(camps.id, campId)).run();
      tx.delete(settings)
        .where(and(eq(settings.key, 'current_camp_id'), eq(settings.value, campId)))
        .run();
    });
    return Promise.resolve();
  }
}

/** Ids of rows with a pending outbox item, for "čeká na odeslání" marks in lists. */
export function pendingRowIds(db: LocalDb, campId: string, rowIds: readonly string[]): Set<string> {
  if (rowIds.length === 0) return new Set();
  return new Set(
    db
      .select({ id: outbox.rowId })
      .from(outbox)
      .where(and(eq(outbox.campId, campId), inArray(outbox.rowId, [...rowIds])))
      .all()
      .map((row) => row.id),
  );
}
