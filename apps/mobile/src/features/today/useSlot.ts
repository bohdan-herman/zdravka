import { slotState, type SlotState } from '@zdravka/domain';
import { and, eq, inArray } from 'drizzle-orm';
import { useLiveQuery } from 'drizzle-orm/expo-sqlite';
import { useDatabase } from '../../local-db/database-context';
import { children, diaryEntries, doseEvents, medicationPlans, outbox } from '../../local-db/schema';
import { planFromRow } from '../children/queries';

/** One slot with its child, plan, events and any reviews (dose sheet, A2; resolve, A3). */
export function useSlot(planId: string, slotAt: string) {
  const { database } = useDatabase();
  const planRows = useLiveQuery(
    database.db.select().from(medicationPlans).where(eq(medicationPlans.id, planId)),
    [planId],
  );
  const plan = planRows.data[0] ? planFromRow(planRows.data[0]) : null;
  const childRows = useLiveQuery(
    database.db
      .select()
      .from(children)
      .where(eq(children.id, plan?.childId ?? '')),
    [plan?.childId],
  );
  const events = useLiveQuery(
    database.db
      .select()
      .from(doseEvents)
      .where(and(eq(doseEvents.planId, planId), eq(doseEvents.slotAt, slotAt))),
    [planId, slotAt],
  );
  const eventIds = events.data.map((event) => event.id);
  const reviews = useLiveQuery(
    database.db.select().from(diaryEntries).where(inArray(diaryEntries.resolvesDoseEventId, eventIds)),
    [eventIds.join(',')],
  );
  const pending = useLiveQuery(
    database.db.select({ id: outbox.rowId }).from(outbox).where(inArray(outbox.rowId, eventIds)),
    [eventIds.join(',')],
  );
  const resolved = new Set(
    reviews.data.flatMap((review) => (review.resolvesDoseEventId ? [review.resolvesDoseEventId] : [])),
  );
  const state: SlotState = slotState(events.data, resolved);
  return {
    plan,
    child: childRows.data[0] ?? null,
    state,
    reviews: reviews.data,
    pendingIds: new Set(pending.data.map((row) => row.id)),
    loaded: planRows.updatedAt !== undefined && events.updatedAt !== undefined,
  };
}
