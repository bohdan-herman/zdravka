import { DiaryEntryInput } from '@zdravka/contracts';
import type { diaryEntries } from '../../local-db/schema';

export type DiaryRow = typeof diaryEntries.$inferSelect;

/**
 * A local row → the contract entry. Rows come from this device or from the
 * server, so they are parsed again; a row that does not parse is left out of
 * corrections rather than crashing the screen.
 */
export function entryFromRow(row: DiaryRow): DiaryEntryInput | null {
  const bodyPoint =
    row.bodyView && row.bodyX !== null && row.bodyY !== null
      ? { view: row.bodyView, x: row.bodyX, y: row.bodyY, region: row.bodyRegion ?? '' }
      : null;
  const parsed = DiaryEntryInput.safeParse({
    id: row.id,
    campId: row.campId,
    childId: row.childId,
    kind: row.kind,
    occurredAt: row.occurredAt,
    recordedAt: row.recordedAt,
    summary: row.summary,
    details: row.details,
    supersedesId: row.supersedesId,
    parentVisible: row.parentVisible,
    data: JSON.parse(row.data) as unknown,
    ...(row.kind === 'tick' || row.kind === 'injury' ? { bodyPoint } : {}),
    ...(row.kind === 'follow_up' ? { followUpOfId: row.followUpOfId } : {}),
    ...(row.kind === 'dose_review' ? { resolvesDoseEventId: row.resolvesDoseEventId } : {}),
  });
  return parsed.success ? parsed.data : null;
}

/** What the follow-up logic in `packages/domain` reads from a row. */
export function chainFields(row: DiaryRow) {
  return {
    id: row.id,
    kind: row.kind,
    childId: row.childId,
    occurredAt: row.occurredAt,
    recordedAt: row.recordedAt,
    supersedesId: row.supersedesId,
    followUpOfId: row.followUpOfId,
    data: JSON.parse(row.data) as { check?: unknown },
  };
}
