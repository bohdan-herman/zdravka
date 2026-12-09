import type { Mutation } from '@zdravka/contracts';
import { mutationRow } from '@zdravka/domain';
import type { LocalDb } from '../local-db/open-database';
import { outbox } from '../local-db/schema';

/** A local SQLite transaction. */
export type Tx = Parameters<Parameters<LocalDb['transaction']>[0]>[0];

/** Queues a mutation; call inside the same transaction as the local row write (ADR-0008). */
export function enqueue(tx: Tx, campId: string, mutation: Mutation): void {
  const row = mutationRow(mutation);
  tx.insert(outbox)
    .values({
      mutationId: mutation.mutationId,
      campId,
      rowEntity: row.entity,
      rowId: row.id,
      payload: JSON.stringify(mutation),
      createdAt: new Date().toISOString(),
    })
    .run();
}
