import { count, eq, inArray, sum } from 'drizzle-orm';
import { useLiveQuery } from 'drizzle-orm/expo-sqlite';
import { useDatabase } from '../local-db/database-context';
import { children, diaryEntries, doseEvents, medicationPlans, settings } from '../local-db/schema';
import { REMINDER_SETTING_KEYS } from './reminder-settings';

/**
 * A value that changes whenever something reminders depend on changes:
 * plans and children (versions rise on every edit, local or synced), dose
 * events and reviews (append-only, so counts rise) and the device settings.
 */
export function useReminderInputsVersion(campId: string | null): string {
  const { database } = useDatabase();
  const id = campId ?? '';
  const plans = useLiveQuery(
    database.db
      .select({ n: count(), v: sum(medicationPlans.version) })
      .from(medicationPlans)
      .where(eq(medicationPlans.campId, id)),
    [id],
  );
  const kids = useLiveQuery(
    database.db
      .select({ v: sum(children.version) })
      .from(children)
      .where(eq(children.campId, id)),
    [id],
  );
  const doses = useLiveQuery(
    database.db.select({ n: count() }).from(doseEvents).where(eq(doseEvents.campId, id)),
    [id],
  );
  const reviews = useLiveQuery(
    database.db.select({ n: count() }).from(diaryEntries).where(eq(diaryEntries.campId, id)),
    [id],
  );
  const prefs = useLiveQuery(
    database.db.select().from(settings).where(inArray(settings.key, REMINDER_SETTING_KEYS)),
  );
  return JSON.stringify([id, plans.data, kids.data, doses.data, reviews.data, prefs.data]);
}
