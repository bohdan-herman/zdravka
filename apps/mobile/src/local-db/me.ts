import { and, eq } from 'drizzle-orm';
import { getDeviceId } from './device-id';
import type { LocalDb } from './open-database';
import { camps, members } from './schema';

/** Who records on this device: the server sets the same values again from the session (T-17). */
export type Recorder = { userId: string | null; name: string; deviceId: string };

/** Until the first pull names the member, the device's own records show *Já*. */
const UNKNOWN_NAME = 'Já';

export function currentRecorder(db: LocalDb, campId: string): Recorder {
  const camp = db.select({ userId: camps.userId }).from(camps).where(eq(camps.id, campId)).get();
  const userId = camp?.userId ?? null;
  const member = userId
    ? db
        .select({ name: members.displayName })
        .from(members)
        .where(and(eq(members.campId, campId), eq(members.userId, userId)))
        .get()
    : undefined;
  return { userId, name: member?.name ?? UNKNOWN_NAME, deviceId: getDeviceId(db) };
}
