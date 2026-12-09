import { eq } from 'drizzle-orm';
import { newId } from '../lib/ids';
import type { LocalDb } from './open-database';
import { settings } from './schema';

const DEVICE_ID = 'device_id';

/**
 * This installation's id, sent with every push (records carry it). It lives
 * in the database, so a wipe (sign-out, account deletion) rotates it.
 */
export function getDeviceId(db: LocalDb): string {
  const row = db.select().from(settings).where(eq(settings.key, DEVICE_ID)).get();
  if (row) return row.value;
  const id = newId();
  db.insert(settings).values({ key: DEVICE_ID, value: id }).onConflictDoNothing().run();
  return db.select().from(settings).where(eq(settings.key, DEVICE_ID)).get()?.value ?? id;
}
