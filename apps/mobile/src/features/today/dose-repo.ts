import { DoseEventInput, type DoseStatus, type Mutation } from '@zdravka/contracts';
import { newId } from '../../lib/ids';
import { currentRecorder } from '../../local-db/me';
import type { LocalDb } from '../../local-db/open-database';
import { doseEvents } from '../../local-db/schema';
import { enqueue } from '../../sync/outbox';

export type DoseRecordInput = {
  campId: string;
  childId: string;
  planId: string;
  slotAt: string | null;
  status: DoseStatus;
  note: string | null;
};

/**
 * Records a dose outcome (US-06): an append-only local row and its outbox
 * item in one SQLite transaction, so it is on screen at once and reaches
 * the server whenever there is signal. Undo and corrections are new rows.
 */
export function recordDose(db: LocalDb, input: DoseRecordInput, now = new Date()): string {
  const dose = DoseEventInput.parse({ id: newId(), ...input, recordedAt: now.toISOString() });
  const me = currentRecorder(db, dose.campId);
  const mutation: Mutation = { type: 'dose.record', mutationId: newId(), dose };
  db.transaction((tx) => {
    tx.insert(doseEvents)
      .values({
        ...dose,
        recordedById: me.userId,
        recordedByName: me.name,
        deviceId: me.deviceId,
        receivedAt: null,
      })
      .run();
    enqueue(tx, dose.campId, mutation);
  });
  return dose.id;
}

/**
 * *Zpět* on the toast after a record: an `undone` that cancels this phone's
 * record of the slot, so the slot shows what stood before — another phone's
 * dose stays the only *given* (QA-MOB-2). Never a re-record of the earlier
 * status, which would count as this phone's own dose.
 */
export function undoDose(
  db: LocalDb,
  slot: Omit<DoseRecordInput, 'status' | 'note'>,
  now = new Date(),
): string {
  return recordDose(db, { ...slot, status: 'undone', note: null }, now);
}
