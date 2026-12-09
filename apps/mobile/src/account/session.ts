import { signInAnonymously } from '../api/client';
import { deleteSessionToken, readSessionToken } from '../api/session-store';
import { staffApi } from '../api/staff';
import { destroyLocalDatabase, type LocalDatabase } from '../local-db/open-database';
import { expoNotificationApi } from '../notifications/expo-api';
import { cancelAllReminders } from '../notifications/scheduler';

/** Onboarding signs the device in once (anonymous account, ADR-0006). */
export async function ensureSignedIn(): Promise<void> {
  if (await readSessionToken()) return;
  await signInAnonymously();
}

/** Removes the session token, the database and its key from the device (ADR-0012 § 8). */
export async function wipeDevice(database: LocalDatabase): Promise<void> {
  // No reminder may outlive the data it is about.
  await cancelAllReminders(expoNotificationApi).catch(() => undefined);
  await destroyLocalDatabase(database);
  await deleteSessionToken();
}

/**
 * *Odhlásit*: the server deletes the session; the device is wiped either way.
 * Returns false when the server could not be told (offline): the session then
 * expires on its own, and the device holds nothing anymore.
 */
export async function signOut(database: LocalDatabase): Promise<boolean> {
  let serverSignedOut = true;
  try {
    await staffApi.signOut();
  } catch {
    serverSignedOut = false;
  }
  await wipeDevice(database);
  return serverSignedOut;
}
