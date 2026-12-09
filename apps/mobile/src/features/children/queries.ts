import { ChildDto, PlanDto } from '@zdravka/contracts';
import { and, asc, eq } from 'drizzle-orm';
import { useLiveQuery } from 'drizzle-orm/expo-sqlite';
import { useDatabase } from '../../local-db/database-context';
import { children, medicationPlans, outbox } from '../../local-db/schema';

/** Local rows → contract DTOs (the schema stores lists as JSON text). */
export function planFromRow(row: typeof medicationPlans.$inferSelect): PlanDto {
  return PlanDto.parse({ ...row, scheduleTimes: JSON.parse(row.scheduleTimes) as unknown });
}
export function childFromRow(row: typeof children.$inferSelect): ChildDto {
  return ChildDto.parse(row);
}

export function useCampChildren(campId: string) {
  const { database } = useDatabase();
  const childRows = useLiveQuery(database.db.select().from(children).where(eq(children.campId, campId)), [
    campId,
  ]);
  const planRows = useLiveQuery(
    database.db.select().from(medicationPlans).where(eq(medicationPlans.campId, campId)),
    [campId],
  );
  const pendingRows = useLiveQuery(
    database.db
      .select({ id: outbox.rowId })
      .from(outbox)
      .where(and(eq(outbox.campId, campId), eq(outbox.rowEntity, 'child'))),
    [campId],
  );
  return {
    children: childRows.data,
    plans: planRows.data,
    pending: new Set(pendingRows.data.map((row) => row.id)),
    loaded: childRows.updatedAt !== undefined,
  };
}

export function useChild(childId: string) {
  const { database } = useDatabase();
  const childRow = useLiveQuery(database.db.select().from(children).where(eq(children.id, childId)), [
    childId,
  ]);
  const planRows = useLiveQuery(
    database.db
      .select()
      .from(medicationPlans)
      .where(eq(medicationPlans.childId, childId))
      .orderBy(asc(medicationPlans.drugName)),
    [childId],
  );
  const pendingRows = useLiveQuery(
    database.db.select({ id: outbox.rowId }).from(outbox).where(eq(outbox.rowId, childId)),
    [childId],
  );
  const row = childRow.data[0];
  return {
    child: row ? childFromRow(row) : null,
    plans: planRows.data.map(planFromRow),
    pending: pendingRows.data.length > 0,
    loaded: childRow.updatedAt !== undefined,
  };
}
