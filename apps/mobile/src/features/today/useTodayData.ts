import {
  addDays,
  expandSlots,
  groupIntoRounds,
  slotKey,
  slotStates,
  todayRounds,
  zonedInstant,
  type Round,
  type RoundProgress,
  type Slot,
  type SlotState,
} from '@zdravka/domain';
import { and, eq, gte, isNotNull } from 'drizzle-orm';
import { useLiveQuery } from 'drizzle-orm/expo-sqlite';
import { useEffect, useMemo, useState } from 'react';
import type { LocalCamp } from '../../local-db/camps-repo';
import { useDatabase } from '../../local-db/database-context';
import { children, diaryEntries, doseEvents, medicationPlans, outbox } from '../../local-db/schema';
import { todayIn } from '../../ui/format';

/** *Dnes* re-evaluates "current" and "overdue" this often. */
const CLOCK_TICK_MS = 30_000;

export type TodayChild = typeof children.$inferSelect;
export type TodayPlan = Omit<typeof medicationPlans.$inferSelect, 'scheduleTimes'> & {
  scheduleTimes: string[];
};

export type DoubleDoseAlert = { slot: Slot; state: SlotState };

export type TodayData = {
  today: string;
  now: Date;
  rounds: RoundProgress[];
  states: ReadonlyMap<string, SlotState>;
  children: ReadonlyMap<string, TodayChild>;
  plans: ReadonlyMap<string, TodayPlan>;
  /** Dose event ids still in the outbox (shown with a clock). */
  pendingDoseIds: ReadonlySet<string>;
  alerts: DoubleDoseAlert[];
  /** The first round tomorrow, for a quiet day. */
  nextRound: Round | null;
  hasPlans: boolean;
  loaded: boolean;
};

function useClock(): Date {
  const [now, setNow] = useState(() => new Date());
  useEffect(() => {
    const interval = setInterval(() => setNow(new Date()), CLOCK_TICK_MS);
    return () => clearInterval(interval);
  }, []);
  return now;
}

/** Everything *Dnes* shows, from the local database only (A1). */
export function useTodayData(camp: LocalCamp): TodayData {
  const { database } = useDatabase();
  const now = useClock();
  const today = todayIn(camp.timezone, now);
  // Double-dose alerts look back to yesterday (A1: *čt 19:30* on Friday).
  const since = zonedInstant(addDays(today, -1), '00:00', camp.timezone).toISOString();

  const planRows = useLiveQuery(
    database.db.select().from(medicationPlans).where(eq(medicationPlans.campId, camp.id)),
    [camp.id],
  );
  const childRows = useLiveQuery(database.db.select().from(children).where(eq(children.campId, camp.id)), [
    camp.id,
  ]);
  const eventRows = useLiveQuery(
    database.db
      .select()
      .from(doseEvents)
      .where(and(eq(doseEvents.campId, camp.id), gte(doseEvents.slotAt, since))),
    [camp.id, since],
  );
  const reviewRows = useLiveQuery(
    database.db
      .select({ id: diaryEntries.resolvesDoseEventId })
      .from(diaryEntries)
      .where(and(eq(diaryEntries.campId, camp.id), isNotNull(diaryEntries.resolvesDoseEventId))),
    [camp.id],
  );
  const pendingRows = useLiveQuery(
    database.db
      .select({ id: outbox.rowId })
      .from(outbox)
      .where(and(eq(outbox.campId, camp.id), eq(outbox.rowEntity, 'dose_event'))),
    [camp.id],
  );

  return useMemo(() => {
    const dayStart = (offset: number) => zonedInstant(addDays(today, offset), '00:00', camp.timezone);
    const plans = new Map(
      planRows.data.map((row) => [
        row.id,
        { ...row, scheduleTimes: JSON.parse(row.scheduleTimes) as string[] },
      ]),
    );
    const childMap = new Map(childRows.data.map((row) => [row.id, row]));
    const departed = new Map(
      childRows.data.flatMap((row) => (row.departedAt ? [[row.id, row.departedAt] as const] : [])),
    );
    const resolved = new Set(reviewRows.data.flatMap((row) => (row.id ? [row.id] : [])));
    const states = slotStates(eventRows.data, resolved);
    const planList = [...plans.values()];

    const window = (from: Date, to: Date) =>
      expandSlots(planList, { from, to, timeZone: camp.timezone }, departed);
    const todaySlots = window(dayStart(0), dayStart(1));
    const recentSlots = window(dayStart(-1), dayStart(1));
    const alerts = recentSlots.flatMap((slot) => {
      const state = states.get(slotKey(slot));
      return state?.possibleDoubleDose ? [{ slot, state }] : [];
    });

    return {
      today,
      now,
      rounds: todayRounds(groupIntoRounds(todaySlots), states, now),
      states,
      children: childMap,
      plans,
      pendingDoseIds: new Set(pendingRows.data.map((row) => row.id)),
      alerts,
      nextRound: groupIntoRounds(window(dayStart(1), dayStart(2)))[0] ?? null,
      hasPlans: planList.some((plan) => !plan.asNeeded && plan.discontinuedAt === null),
      loaded: planRows.updatedAt !== undefined && eventRows.updatedAt !== undefined,
    };
  }, [planRows, childRows, eventRows, reviewRows, pendingRows, now, today, camp.timezone]);
}
