import { inArray } from 'drizzle-orm';
import { useLiveQuery } from 'drizzle-orm/expo-sqlite';
import { useDatabase } from '../local-db/database-context';
import { settings } from '../local-db/schema';
import { REMINDER_SETTING_KEYS, reminderSettingsFrom, type ReminderSettings } from './reminder-settings';

/** This device's reminder settings, live (A13 *Nastavení*). */
export function useReminderSettings(role: 'medic' | 'leader'): ReminderSettings {
  const { database } = useDatabase();
  const rows = useLiveQuery(
    database.db.select().from(settings).where(inArray(settings.key, REMINDER_SETTING_KEYS)),
  );
  return reminderSettingsFrom(rows.data, role);
}
