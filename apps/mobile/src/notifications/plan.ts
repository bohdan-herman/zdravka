import {
  dueChecks,
  expandSlots,
  groupIntoRounds,
  plannedCheckReminders,
  plannedReminders,
  REMINDER_WINDOW_MS,
  slotStates,
  type Reminder,
} from '@zdravka/domain';
import { and, eq, gte, inArray, isNotNull } from 'drizzle-orm';
import { chainFields } from '../features/diary/entry-rows';
import type { LocalCamp } from '../local-db/camps-repo';
import type { LocalDb } from '../local-db/open-database';
import { children, diaryEntries, doseEvents, medicationPlans } from '../local-db/schema';
import { readReminderSettings } from './reminder-settings';

/** Re-reminders look back this far (the longest interval) for "not here" records. */
const LOOKBACK_MS = 3 * 3_600_000;

/** The reminders this device should hold for `camp` now, read from the local database. */
export function remindersForCamp(db: LocalDb, camp: LocalCamp, now = new Date()): Reminder[] {
  const settings = readReminderSettings(db, camp.role);
  if (!settings.enabled) return [];
  const from = new Date(now.getTime() - LOOKBACK_MS);
  const to = new Date(now.getTime() + REMINDER_WINDOW_MS);

  const plans = db
    .select()
    .from(medicationPlans)
    .where(eq(medicationPlans.campId, camp.id))
    .all()
    .map((row) => ({ ...row, scheduleTimes: JSON.parse(row.scheduleTimes) as string[] }));
  const departed = new Map(
    db
      .select({ id: children.id, departedAt: children.departedAt })
      .from(children)
      .where(and(eq(children.campId, camp.id), isNotNull(children.departedAt)))
      .all()
      .map((row) => [row.id, row.departedAt ?? '']),
  );
  const events = db
    .select()
    .from(doseEvents)
    .where(and(eq(doseEvents.campId, camp.id), gte(doseEvents.slotAt, from.toISOString())))
    .all();
  const resolved = new Set(
    db
      .select({ id: diaryEntries.resolvesDoseEventId })
      .from(diaryEntries)
      .where(and(eq(diaryEntries.campId, camp.id), isNotNull(diaryEntries.resolvesDoseEventId)))
      .all()
      .flatMap((row) => (row.id ? [row.id] : [])),
  );

  const tickRows = db
    .select()
    .from(diaryEntries)
    .where(and(eq(diaryEntries.campId, camp.id), inArray(diaryEntries.kind, ['tick', 'follow_up'])))
    .all();

  const rounds = groupIntoRounds(expandSlots(plans, { from, to, timeZone: camp.timezone }, departed));
  return [
    ...plannedReminders({
      campId: camp.id,
      rounds,
      states: slotStates(events, resolved),
      now,
      intervalMin: settings.intervalMin,
    }),
    // Tick checks ring at 09:00 on their day (M4.3); counts only, like the rounds.
    ...plannedCheckReminders({
      campId: camp.id,
      checks: dueChecks(tickRows.map(chainFields), { timeZone: camp.timezone, endsOn: camp.endsOn }),
      timeZone: camp.timezone,
      now,
    }),
  ];
}
