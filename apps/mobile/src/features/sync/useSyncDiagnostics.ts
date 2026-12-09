import { count, eq } from 'drizzle-orm';
import { useLiveQuery } from 'drizzle-orm/expo-sqlite';
import { useDatabase } from '../../local-db/database-context';
import { camps, outbox } from '../../local-db/schema';

/** Diagnostika rows for sync (04 § A13): outbox size, last sync, cursor. */
export function useSyncDiagnostics(campId: string | null) {
  const { database } = useDatabase();
  const outboxRows = useLiveQuery(
    database.db
      .select({ n: count() })
      .from(outbox)
      .where(eq(outbox.campId, campId ?? '')),
    [campId],
  );
  const campRows = useLiveQuery(
    database.db
      .select({ cursor: camps.cursor, epoch: camps.epoch, lastSyncAt: camps.lastSyncAt })
      .from(camps)
      .where(eq(camps.id, campId ?? '')),
    [campId],
  );
  const camp = campRows.data[0];
  return {
    outbox: outboxRows.data[0]?.n ?? 0,
    cursor: camp?.cursor ?? 0,
    epoch: camp?.epoch ?? 0,
    lastSyncAt: camp?.lastSyncAt ?? null,
  };
}
