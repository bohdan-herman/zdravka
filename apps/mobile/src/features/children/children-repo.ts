import { ChildInput, PlanInput, type Mutation } from '@zdravka/contracts';
import { nextEdit } from '@zdravka/domain';
import { newId } from '../../lib/ids';
import type { LocalDb } from '../../local-db/open-database';
import { children, medicationPlans } from '../../local-db/schema';
import { enqueue, type Tx } from '../../sync/outbox';
import { childValues, planValues } from '../../sync/rows';

/**
 * Medic edits of a child (US-03): the local row and its outbox item in one
 * SQLite transaction. The version is predicted (ADR-0008), so several
 * offline edits of one child apply in order. `alsoWrite` joins that
 * transaction: the accept of the questionnaire the edit came from (design N-3).
 */
export function saveChild(
  db: LocalDb,
  input: ChildInput,
  localVersion: number | null,
  alsoWrite?: (tx: Tx) => void,
): void {
  const child = ChildInput.parse(input);
  const { baseVersion, version } = nextEdit(localVersion);
  const mutation: Mutation = { type: 'child.upsert', mutationId: newId(), baseVersion, child };
  db.transaction((tx) => {
    const values = childValues({ ...child, version });
    tx.insert(children).values(values).onConflictDoUpdate({ target: children.id, set: values }).run();
    enqueue(tx, child.campId, mutation);
    alsoWrite?.(tx);
  });
}

/** A medication plan (US-04); same rules as children. */
export function savePlan(db: LocalDb, input: PlanInput, localVersion: number | null): void {
  const plan = PlanInput.parse(input);
  const { baseVersion, version } = nextEdit(localVersion);
  const mutation: Mutation = { type: 'plan.upsert', mutationId: newId(), baseVersion, plan };
  db.transaction((tx) => {
    const values = planValues({ ...plan, version });
    tx.insert(medicationPlans)
      .values(values)
      .onConflictDoUpdate({ target: medicationPlans.id, set: values })
      .run();
    enqueue(tx, plan.campId, mutation);
  });
}
