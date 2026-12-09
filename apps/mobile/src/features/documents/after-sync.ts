import type { LocalDb } from '../../local-db/open-database';
import { prefetchDocuments, uploadPendingDocuments } from './documents-repo';

let busy = false;

/**
 * File work after a successful sync, one run at a time: this device's photos
 * go up, then (medic, Wi-Fi) the camp's documents come down. Failures wait
 * for the next sync; nothing here blocks the sync pill.
 */
export async function afterSync(
  db: LocalDb,
  campId: string,
  input: { role: string; wifi: boolean; requested?: boolean },
): Promise<void> {
  if (busy) return;
  busy = true;
  try {
    await uploadPendingDocuments(db, campId);
    await prefetchDocuments(db, campId, {
      role: input.role,
      wifi: input.wifi,
      requested: input.requested ?? false,
    });
  } catch {
    // Retried after the next sync.
  } finally {
    busy = false;
  }
}
