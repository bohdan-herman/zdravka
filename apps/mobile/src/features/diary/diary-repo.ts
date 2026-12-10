import { DiaryEntryInput, type Mutation } from '@zdravka/contracts';
import { newId } from '../../lib/ids';
import { currentRecorder } from '../../local-db/me';
import type { LocalDb } from '../../local-db/open-database';
import { diaryEntries } from '../../local-db/schema';
import { enqueue } from '../../sync/outbox';

/** Local columns of an entry (kind-specific links are null unless the kind has them). */
export function diaryValues(entry: DiaryEntryInput) {
  const point = 'bodyPoint' in entry ? entry.bodyPoint : null;
  return {
    id: entry.id,
    campId: entry.campId,
    childId: entry.childId,
    kind: entry.kind,
    occurredAt: entry.occurredAt,
    summary: entry.summary,
    details: entry.details,
    bodyView: point?.view ?? null,
    bodyX: point?.x ?? null,
    bodyY: point?.y ?? null,
    bodyRegion: point?.region ?? null,
    data: JSON.stringify(entry.data),
    supersedesId: entry.supersedesId,
    followUpOfId: entry.kind === 'follow_up' ? entry.followUpOfId : null,
    resolvesDoseEventId: entry.kind === 'dose_review' ? entry.resolvesDoseEventId : null,
    parentVisible: entry.parentVisible,
    recordedAt: entry.recordedAt,
  };
}

/**
 * Appends a diary entry (US-09…US-11): never an update. A correction is a
 * new entry with `supersedesId`. Local row and outbox item in one transaction.
 */
export function appendDiaryEntry(db: LocalDb, input: DiaryEntryInput): void {
  const entry = DiaryEntryInput.parse(input);
  const me = currentRecorder(db, entry.campId);
  const mutation: Mutation = { type: 'diary.append', mutationId: newId(), entry };
  db.transaction((tx) => {
    tx.insert(diaryEntries)
      .values({
        ...diaryValues(entry),
        recordedById: me.userId,
        recordedByName: me.name,
        deviceId: me.deviceId,
        receivedAt: null,
      })
      .run();
    enqueue(tx, entry.campId, mutation);
  });
}
