import type { Change, Mutation, MutationResult, PullResponse } from '@zdravka/contracts';
import { mutationRow, resultAction, type OutboxItem, type SyncStore } from './engine.ts';

export type Problem = {
  mutationId: string;
  mutation: Mutation;
  status: 'conflict' | 'rejected';
  code: string | null;
};

type CampState = {
  cursor: number;
  epoch: number;
  role: 'medic' | 'leader' | null;
  rows: Map<string, Map<string, unknown>>;
  outbox: OutboxItem[];
  problems: Problem[];
};

/**
 * The protocol's device side in memory: the reference the SQLite store on
 * the phone follows, and the "device" of the property-based sync test.
 */
export class MemorySyncStore implements SyncStore {
  private readonly camps = new Map<string, CampState>();

  private camp(campId: string): CampState {
    let state = this.camps.get(campId);
    if (!state) {
      state = { cursor: 0, epoch: 0, role: null, rows: new Map(), outbox: [], problems: [] };
      this.camps.set(campId, state);
    }
    return state;
  }

  private table(campId: string, entity: string): Map<string, unknown> {
    const rows = this.camp(campId).rows;
    let table = rows.get(entity);
    if (!table) {
      table = new Map();
      rows.set(entity, table);
    }
    return table;
  }

  /** A local write: the row and its outbox item together (one SQLite transaction on the phone). */
  write(campId: string, mutation: Mutation, row: unknown): void {
    const { entity, id } = mutationRow(mutation);
    this.table(campId, entity).set(id, row);
    this.camp(campId).outbox.push({ mutationId: mutation.mutationId, mutation });
  }

  rows(campId: string, entity: string): ReadonlyMap<string, unknown> {
    return this.table(campId, entity);
  }

  outbox(campId: string): readonly OutboxItem[] {
    return this.camp(campId).outbox;
  }

  problems(campId: string): readonly Problem[] {
    return this.camp(campId).problems;
  }

  has(campId: string): boolean {
    return this.camps.has(campId);
  }

  // The store is synchronous; the interface is async for SQLite and tests alike.
  cursor(campId: string) {
    const { cursor, epoch } = this.camp(campId);
    return Promise.resolve({ cursor, epoch });
  }

  outboxBatch(campId: string, limit: number) {
    return Promise.resolve(this.camp(campId).outbox.slice(0, limit));
  }

  applyPushResults(campId: string, items: readonly OutboxItem[], results: readonly MutationResult[]) {
    const state = this.camp(campId);
    const byId = new Map(results.map((result) => [result.mutationId, result]));
    for (const item of items) {
      const result = byId.get(item.mutationId);
      if (!result) continue; // not answered: stays in the outbox
      state.outbox = state.outbox.filter((other) => other.mutationId !== item.mutationId);
      const action = resultAction(item.mutation, result);
      if (action.kind === 'drop') continue;
      state.problems.push({
        mutationId: item.mutationId,
        mutation: item.mutation,
        status: result.status === 'conflict' ? 'conflict' : 'rejected',
        code: result.status === 'rejected' ? result.code : null,
      });
      const row = mutationRow(item.mutation);
      if (action.kind === 'replace' && result.status === 'conflict') {
        this.table(campId, result.current.entity).set(result.current.data.id, result.current.data);
      } else if (action.kind === 'remove') {
        this.table(campId, row.entity).delete(row.id);
      } else if (action.kind === 'refetch') {
        state.cursor = 0;
      }
    }
    return Promise.resolve();
  }

  applyPullPage(campId: string, page: PullResponse) {
    const state = this.camp(campId);
    const pending = new Set(
      state.outbox.map((item) => `${mutationRow(item.mutation).entity}:${mutationRow(item.mutation).id}`),
    );
    for (const change of page.changes) this.applyChange(campId, change, pending);
    state.cursor = page.nextCursor;
    state.epoch = page.epoch;
    state.role = page.role;
    return Promise.resolve();
  }

  private applyChange(campId: string, change: Change, pending: ReadonlySet<string>) {
    if (pending.has(`${change.entity}:${change.rowId}`)) return; // rebase rule
    const table = this.table(campId, change.entity);
    if (change.op === 'delete') table.delete(change.rowId);
    else table.set(change.rowId, change.data);
  }

  resetForResync(campId: string) {
    const state = this.camp(campId);
    state.rows = new Map();
    state.cursor = 0;
    return Promise.resolve();
  }

  wipeCamp(campId: string) {
    this.camps.delete(campId);
    return Promise.resolve();
  }
}
