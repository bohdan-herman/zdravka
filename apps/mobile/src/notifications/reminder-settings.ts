import {
  DEFAULT_REMINDER_INTERVAL_MIN,
  REMINDER_INTERVALS_MIN,
  type ReminderInterval,
} from '@zdravka/domain';
import { inArray } from 'drizzle-orm';
import type { LocalDb } from '../local-db/open-database';
import { settings } from '../local-db/schema';

/** Per-device settings (ADR-0009): two phones do not both ring unless wanted. */
export const REMINDERS_ENABLED = 'reminders_enabled';
export const REMINDER_INTERVAL = 'reminder_interval_min';
export const NOTIFICATION_PRIMER_SEEN = 'notification_primer_seen';
export const SWIPE_HINT_COUNT = 'swipe_hint_count';

export type ReminderSettings = { enabled: boolean; intervalMin: ReminderInterval };

/** Settings rows → values; medics are reminded by default, leaders are not. */
export function reminderSettingsFrom(
  rows: readonly { key: string; value: string }[],
  role: 'medic' | 'leader',
): ReminderSettings {
  const value = (key: string) => rows.find((row) => row.key === key)?.value;
  const enabled = value(REMINDERS_ENABLED);
  const interval = Number(value(REMINDER_INTERVAL));
  return {
    enabled: enabled === undefined ? role === 'medic' : enabled === '1',
    intervalMin: REMINDER_INTERVALS_MIN.find((n) => n === interval) ?? DEFAULT_REMINDER_INTERVAL_MIN,
  };
}

export const REMINDER_SETTING_KEYS = [REMINDERS_ENABLED, REMINDER_INTERVAL];

export function readReminderSettings(db: LocalDb, role: 'medic' | 'leader'): ReminderSettings {
  return reminderSettingsFrom(
    db.select().from(settings).where(inArray(settings.key, REMINDER_SETTING_KEYS)).all(),
    role,
  );
}

export function writeSetting(db: LocalDb, key: string, value: string): void {
  db.insert(settings)
    .values({ key, value })
    .onConflictDoUpdate({ target: settings.key, set: { value } })
    .run();
}
