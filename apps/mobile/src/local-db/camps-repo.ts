import type { CampDto } from '@zdravka/contracts';
import { eq } from 'drizzle-orm';
import type { LocalDb } from './open-database';
import { camps, settings } from './schema';

export const CURRENT_CAMP_KEY = 'current_camp_id';

export type LocalCamp = typeof camps.$inferSelect;

/** Stores the server's view of a camp; the sync cursor is kept. */
export async function saveCamp(db: LocalDb, camp: CampDto): Promise<void> {
  const values = {
    id: camp.id,
    name: camp.name,
    startsOn: camp.startsOn,
    endsOn: camp.endsOn,
    timezone: camp.timezone,
    isDemo: camp.isDemo,
    demoExpiresAt: camp.demoExpiresAt,
    closedAt: camp.closedAt,
    reportsPublishedAt: camp.reportsPublishedAt,
    version: camp.version,
    role: camp.role,
  };
  await db.insert(camps).values(values).onConflictDoUpdate({ target: camps.id, set: values });
}

export async function setCurrentCamp(db: LocalDb, campId: string): Promise<void> {
  await db
    .insert(settings)
    .values({ key: CURRENT_CAMP_KEY, value: campId })
    .onConflictDoUpdate({ target: settings.key, set: { value: campId } });
}

/** The camp the app shows, or null before the first camp is created or joined. */
export async function getCurrentCamp(db: LocalDb): Promise<LocalCamp | null> {
  const [row] = await db.select().from(settings).where(eq(settings.key, CURRENT_CAMP_KEY));
  if (!row) return null;
  const [camp] = await db.select().from(camps).where(eq(camps.id, row.value));
  return camp ?? null;
}
