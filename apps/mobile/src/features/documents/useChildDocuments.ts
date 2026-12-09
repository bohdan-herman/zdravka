import { and, desc, eq, isNull } from 'drizzle-orm';
import { useLiveQuery } from 'drizzle-orm/expo-sqlite';
import { useDatabase } from '../../local-db/database-context';
import { childDocuments, documentBlobs } from '../../local-db/schema';

/** A child's documents and which of them are on this device (no bytes are read here). */
export function useChildDocuments(childId: string) {
  const { database } = useDatabase();
  const docs = useLiveQuery(
    database.db
      .select()
      .from(childDocuments)
      .where(and(eq(childDocuments.childId, childId), isNull(childDocuments.deletedAt)))
      .orderBy(desc(childDocuments.createdAt)),
    [childId],
  );
  const local = useLiveQuery(
    database.db
      .select({ id: documentBlobs.id })
      .from(documentBlobs)
      .innerJoin(childDocuments, eq(childDocuments.id, documentBlobs.id))
      .where(eq(childDocuments.childId, childId)),
    [childId],
  );
  return { documents: docs.data, onDevice: new Set(local.data.map((row) => row.id)) };
}
