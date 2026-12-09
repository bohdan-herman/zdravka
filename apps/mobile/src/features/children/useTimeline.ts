import { and, desc, eq, gte, lt, or } from 'drizzle-orm';
import { useLiveQuery } from 'drizzle-orm/expo-sqlite';
import { useCallback, useMemo, useState } from 'react';
import type { LocalCamp } from '../../local-db/camps-repo';
import { useDatabase } from '../../local-db/database-context';
import type { LocalDb } from '../../local-db/open-database';
import { diaryEntries, doseEvents, medicationPlans, outbox } from '../../local-db/schema';
import { todayIn } from '../../ui/format';
import type { DiaryRow } from '../diary/entry-rows';
import { TIMELINE_PAGE, timelineItems } from './timeline';

type Cursor = { occurredAt: string; id: string };

/** One keyset page of a child's diary, older than `before` (ADR-0008 pages of 50). */
export function diaryPage(
  db: LocalDb,
  childId: string,
  before: Cursor | null,
  limit = TIMELINE_PAGE,
): DiaryRow[] {
  const older = before
    ? or(
        lt(diaryEntries.occurredAt, before.occurredAt),
        and(eq(diaryEntries.occurredAt, before.occurredAt), lt(diaryEntries.id, before.id)),
      )
    : undefined;
  return db
    .select()
    .from(diaryEntries)
    .where(and(eq(diaryEntries.childId, childId), older))
    .orderBy(desc(diaryEntries.occurredAt), desc(diaryEntries.id))
    .limit(limit)
    .all();
}

/**
 * The child's *Deník*: the newest page is live; older pages load on demand by
 * keyset. Doses are read for the same span, so the two never interleave
 * wrongly at a page boundary.
 */
export function useTimeline(camp: LocalCamp, childId: string) {
  const { database } = useDatabase();
  const first = useLiveQuery(
    database.db
      .select()
      .from(diaryEntries)
      .where(eq(diaryEntries.childId, childId))
      .orderBy(desc(diaryEntries.occurredAt), desc(diaryEntries.id))
      .limit(TIMELINE_PAGE),
    [childId],
  );
  const [older, setOlder] = useState<DiaryRow[]>([]);
  const [exhausted, setExhausted] = useState(false);
  const entries = useMemo(() => [...first.data, ...older], [first.data, older]);
  const hasMore = !exhausted && first.data.length === TIMELINE_PAGE;
  const oldest = entries.at(-1);
  const since = hasMore && oldest ? oldest.occurredAt : '';

  const doses = useLiveQuery(
    database.db
      .select()
      .from(doseEvents)
      .where(and(eq(doseEvents.childId, childId), gte(doseEvents.recordedAt, since))),
    [childId, since],
  );
  const plans = useLiveQuery(
    database.db
      .select({
        id: medicationPlans.id,
        drugName: medicationPlans.drugName,
        doseText: medicationPlans.doseText,
      })
      .from(medicationPlans)
      .where(eq(medicationPlans.childId, childId)),
    [childId],
  );
  const pending = useLiveQuery(
    database.db.select({ id: outbox.rowId }).from(outbox).where(eq(outbox.campId, camp.id)),
    [camp.id],
  );

  const loadMore = useCallback(() => {
    if (!hasMore || !oldest) return;
    const page = diaryPage(database.db, childId, { occurredAt: oldest.occurredAt, id: oldest.id });
    if (page.length < TIMELINE_PAGE) setExhausted(true);
    setOlder((current) => [...current, ...page]);
  }, [database.db, childId, hasMore, oldest]);

  const items = useMemo(
    () =>
      timelineItems({
        entries,
        doses: doses.data,
        plans: plans.data,
        pendingIds: new Set(pending.data.map((row) => row.id)),
        camp,
        today: todayIn(camp.timezone),
      }),
    [entries, doses.data, plans.data, pending.data, camp],
  );

  return { items, entries, hasMore, loadMore, loaded: first.updatedAt !== undefined };
}
