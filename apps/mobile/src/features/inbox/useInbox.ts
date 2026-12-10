import { departureBoard } from '@zdravka/domain';
import { eq } from 'drizzle-orm';
import { useLiveQuery } from 'drizzle-orm/expo-sqlite';
import { useMemo } from 'react';
import { useDatabase } from '../../local-db/database-context';
import type { LocalCamp } from '../../local-db/camps-repo';
import { children, parentLinks, parentSubmissions, submissionReviews } from '../../local-db/schema';
import { todayIn } from '../../ui/format';
import { inboxBadge, inboxItems, latestReviews } from './inbox';

/** Everything *Došlé* and *Tabule odjezdu* show, live from the local DB (works offline). */
export function useInbox(camp: Pick<LocalCamp, 'id' | 'startsOn' | 'timezone'>) {
  const { database } = useDatabase();
  const db = database.db;
  const submissionRows = useLiveQuery(
    db.select().from(parentSubmissions).where(eq(parentSubmissions.campId, camp.id)),
    [camp.id],
  );
  const reviewRows = useLiveQuery(
    db
      .select({
        submissionId: submissionReviews.submissionId,
        outcome: submissionReviews.outcome,
        recordedAt: submissionReviews.recordedAt,
      })
      .from(submissionReviews)
      .where(eq(submissionReviews.campId, camp.id)),
    [camp.id],
  );
  const childRows = useLiveQuery(
    db
      .select({
        id: children.id,
        firstName: children.firstName,
        lastName: children.lastName,
        groupName: children.groupName,
        guardianName: children.guardianName,
        guardianPhone: children.guardianPhone,
        departedAt: children.departedAt,
      })
      .from(children)
      .where(eq(children.campId, camp.id)),
    [camp.id],
  );
  const linkRows = useLiveQuery(
    db
      .select({
        childId: parentLinks.childId,
        lastUsedAt: parentLinks.lastUsedAt,
        revokedAt: parentLinks.revokedAt,
      })
      .from(parentLinks)
      .where(eq(parentLinks.campId, camp.id)),
    [camp.id],
  );

  return useMemo(() => {
    const today = todayIn(camp.timezone);
    const items = inboxItems(submissionRows.data, reviewRows.data, childRows.data, camp.startsOn);
    const latest = latestReviews(reviewRows.data);
    const declarations = submissionRows.data
      .filter((row) => row.kind === 'declaration')
      .map((row) => ({
        childId: row.childId,
        declarationDate: row.declarationDate,
        submittedAt: row.submittedAt,
        dismissed: latest.get(row.id)?.outcome === 'dismissed',
      }));
    const present = childRows.data.filter((child) => child.departedAt === null);
    const board = departureBoard(present, declarations, camp.startsOn);
    const activeLinks = linkRows.data.filter((link) => link.revokedAt === null);
    return {
      today,
      items,
      board,
      badge: inboxBadge(items, board, today, camp.startsOn),
      links: {
        sent: activeLinks.length,
        opened: activeLinks.filter((link) => link.lastUsedAt !== null).length,
      },
      loaded: submissionRows.updatedAt !== undefined && childRows.updatedAt !== undefined,
    };
  }, [submissionRows, reviewRows, childRows, linkRows, camp.timezone, camp.startsOn]);
}
