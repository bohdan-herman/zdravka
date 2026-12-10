import { correctionIndex, regionLabel } from '@zdravka/domain';
import { theme } from '@zdravka/tokens/native';
import { and, eq, isNotNull, or } from 'drizzle-orm';
import { useLiveQuery } from 'drizzle-orm/expo-sqlite';
import { MapPin } from '../../ui/icons';
import { View } from 'react-native';
import { useDatabase } from '../../local-db/database-context';
import { diaryEntries } from '../../local-db/schema';
import { AppText } from '../../ui/AppText';
import { EmptyState } from '../../ui/EmptyState';
import { formatInstant } from '../../ui/format';
import { BodyMap, type NumberedPin } from '../body/BodyMap';
import { KIND_LABEL } from '../diary/entry-form';

const SMALL_MAP_WIDTH = 140;

/**
 * Current body points of a child (latest version of each entry), oldest first,
 * numbered. Corrections are read even without a place: one that removes the
 * place must retire the old pin (QA-MOB-3).
 */
export function useBodyPins(childId: string) {
  const { database } = useDatabase();
  const rows = useLiveQuery(
    database.db
      .select()
      .from(diaryEntries)
      .where(
        and(
          eq(diaryEntries.childId, childId),
          or(isNotNull(diaryEntries.bodyView), isNotNull(diaryEntries.supersedesId)),
        ),
      ),
    [childId],
  );
  const current = correctionIndex(rows.data)
    .current.filter((row) => row.bodyView !== null && row.bodyX !== null && row.bodyY !== null)
    .sort((a, b) => a.occurredAt.localeCompare(b.occurredAt));
  return current.map((row, index) => ({
    row,
    pin: {
      number: index + 1,
      point: {
        view: row.bodyView ?? 'front',
        x: row.bodyX ?? 0,
        y: row.bodyY ?? 0,
        region: row.bodyRegion ?? '',
      },
    } satisfies NumberedPin,
  }));
}

/** A8 *Tělo*: both views with numbered pins and the list that matches the numbers. */
export function ChildBody({ childId, timeZone }: { childId: string; timeZone: string }) {
  const pins = useBodyPins(childId);
  if (pins.length === 0) {
    return (
      <EmptyState
        icon={MapPin}
        title="Žádná místa na těle."
        text="Úrazy a klíšťata s místem se ukážou tady."
      />
    );
  }
  return (
    <View style={{ gap: theme.space[4] }}>
      <View style={{ flexDirection: 'row', justifyContent: 'space-around' }}>
        {(['front', 'back'] as const).map((view) => (
          <View key={view} style={{ alignItems: 'center', gap: theme.space[1] }}>
            <AppText variant="footnote" tone="secondary">
              {view === 'front' ? 'Zepředu' : 'Zezadu'}
            </AppText>
            <BodyMap view={view} width={SMALL_MAP_WIDTH} pins={pins.map((p) => p.pin)} />
          </View>
        ))}
      </View>
      <View style={{ gap: theme.space[2] }}>
        {pins.map(({ row, pin }) => (
          <AppText key={row.id}>
            {`${pin.number} · ${regionLabel(pin.point.region)} · ${KIND_LABEL[row.kind as keyof typeof KIND_LABEL] ?? row.kind} · ${formatInstant(row.occurredAt, timeZone)}`}
          </AppText>
        ))}
      </View>
    </View>
  );
}
