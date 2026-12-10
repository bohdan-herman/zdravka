import { eq } from 'drizzle-orm';
import { useLiveQuery } from 'drizzle-orm/expo-sqlite';
import { CURRENT_CAMP_KEY, type LocalCamp } from '../../local-db/camps-repo';
import { useDatabase } from '../../local-db/database-context';
import { camps, settings } from '../../local-db/schema';

/** The camp the app shows, live from the device database. */
export function useCurrentCamp(): { camp: LocalCamp | null; loaded: boolean } {
  const { database } = useDatabase();
  const { data, updatedAt } = useLiveQuery(
    database.db
      .select({ camp: camps })
      .from(settings)
      .innerJoin(camps, eq(camps.id, settings.value))
      .where(eq(settings.key, CURRENT_CAMP_KEY)),
  );
  return { camp: data[0]?.camp ?? null, loaded: updatedAt !== undefined };
}
