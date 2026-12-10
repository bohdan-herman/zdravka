import { eq } from 'drizzle-orm';
import { useLiveQuery } from 'drizzle-orm/expo-sqlite';
import { useEffect } from 'react';
import { useDatabase } from '../../local-db/database-context';
import { settings } from '../../local-db/schema';
import { setVibrationEnabled } from '../../ui/haptics';

/** *Nastavení → Vibrace* (05 § 4), per device like the reminder settings. */
export const VIBRATION_ENABLED = 'vibration_enabled';

/** On unless switched off: every haptic has a visual twin, so off loses nothing. */
export function vibrationFrom(rows: readonly { key: string; value: string }[]): boolean {
  return rows.find((row) => row.key === VIBRATION_ENABLED)?.value !== '0';
}

/** The stored *Vibrace* value, live; keeps the haptics gate in step with it. */
export function useVibrationSetting(): boolean {
  const { database } = useDatabase();
  const rows = useLiveQuery(database.db.select().from(settings).where(eq(settings.key, VIBRATION_ENABLED)));
  const enabled = vibrationFrom(rows.data);
  useEffect(() => {
    setVibrationEnabled(enabled);
  }, [enabled]);
  return enabled;
}

/** Mounted once under the database provider, so the gate holds from app start. */
export function VibrationSettingSync(): null {
  useVibrationSetting();
  return null;
}
