import { chainRoot, dueChecks, regionLabel, type DueCheck } from '@zdravka/domain';
import { and, eq, inArray } from 'drizzle-orm';
import { useLiveQuery } from 'drizzle-orm/expo-sqlite';
import { useMemo } from 'react';
import type { LocalCamp } from '../../local-db/camps-repo';
import { useDatabase } from '../../local-db/database-context';
import { diaryEntries } from '../../local-db/schema';
import { chainFields, type DiaryRow } from '../diary/entry-rows';

export type CheckItem = DueCheck & { region: string | null; foundAt: string; overdue: boolean };

/** Tick checks for *Dnes → Kontroly* (A1, M4.3): due today or overdue, never after the camp. */
export function checkItems(rows: readonly DiaryRow[], camp: LocalCamp, today: string): CheckItem[] {
  const byId = new Map(rows.map((row) => [row.id, row]));
  return dueChecks(rows.map(chainFields), { timeZone: camp.timezone, endsOn: camp.endsOn })
    .filter((check) => !check.afterCamp && check.dueOn <= today)
    .map((check) => {
      // The latest version of the tick names the place; the chain's first entry is the id.
      const latest = rows
        .filter((row) => row.kind === 'tick' && chainRoot(byId, row.id) === check.tickId)
        .sort((a, b) => b.recordedAt.localeCompare(a.recordedAt))[0];
      return {
        ...check,
        region: latest?.bodyRegion ? regionLabel(latest.bodyRegion) : null,
        foundAt: latest?.occurredAt ?? '',
        overdue: check.dueOn < today,
      };
    })
    .sort((a, b) => a.dueOn.localeCompare(b.dueOn));
}

export function useDueChecks(camp: LocalCamp, today: string): { checks: CheckItem[]; loaded: boolean } {
  const { database } = useDatabase();
  const rows = useLiveQuery(
    database.db
      .select()
      .from(diaryEntries)
      .where(and(eq(diaryEntries.campId, camp.id), inArray(diaryEntries.kind, ['tick', 'follow_up']))),
    [camp.id],
  );
  return useMemo(
    () => ({ checks: checkItems(rows.data, camp, today), loaded: rows.updatedAt !== undefined }),
    [rows, camp, today],
  );
}
