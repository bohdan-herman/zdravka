import { theme } from '@zdravka/tokens/native';
import { router } from 'expo-router';
import { asc, count, eq } from 'drizzle-orm';
import { useLiveQuery } from 'drizzle-orm/expo-sqlite';
import { View } from 'react-native';
import type { LocalCamp } from '../../local-db/camps-repo';
import { useDatabase } from '../../local-db/database-context';
import { outbox, syncProblems } from '../../local-db/schema';
import { describeProblem, discardProblem, retryProblem } from '../../sync/problems';
import { useSync } from '../../sync/SyncProvider';
import { AppText } from '../../ui/AppText';
import { Button } from '../../ui/Button';
import { formatInstant } from '../../ui/format';
import { InfoRow } from '../../ui/InfoRow';
import { ListRow } from '../../ui/ListRow';
import { Screen } from '../../ui/Screen';

const QUEUED_LABEL: Record<string, string> = {
  child: 'Údaje dětí',
  medication_plan: 'Léky',
  dose_event: 'Podání',
  diary_entry: 'Záznamy v deníku',
};

/** 03 § Sync pill → *Synchronizace* sheet, and 04 § A13 *Synchronizace / Problémy*. */
export function SyncScreen({ camp }: { camp: LocalCamp }) {
  const { database } = useDatabase();
  const { pill, lastSyncAt, requestSync } = useSync();
  const queued = useLiveQuery(
    database.db
      .select({ entity: outbox.rowEntity, n: count() })
      .from(outbox)
      .where(eq(outbox.campId, camp.id))
      .groupBy(outbox.rowEntity),
    [camp.id],
  );
  const problems = useLiveQuery(
    database.db
      .select()
      .from(syncProblems)
      .where(eq(syncProblems.campId, camp.id))
      .orderBy(asc(syncProblems.createdAt)),
    [camp.id],
  );
  const last = lastSyncAt ? formatInstant(lastSyncAt, camp.timezone) : 'zatím neproběhla';

  return (
    <Screen>
      <InfoRow label="Stav" value={pill.label} />
      <InfoRow label="Poslední synchronizace" value={last} />
      {queued.data.length > 0 ? (
        <View>
          <AppText variant="footnote" tone="secondary" weight="semibold" accessibilityRole="header">
            Čeká na odeslání
          </AppText>
          {queued.data.map((row) => (
            <InfoRow key={row.entity} label={QUEUED_LABEL[row.entity] ?? row.entity} value={String(row.n)} />
          ))}
        </View>
      ) : null}

      <View style={{ gap: theme.space[3] }}>
        <AppText variant="title3" weight="bold" accessibilityRole="header">
          Problémy
        </AppText>
        {problems.data.length === 0 ? (
          <AppText tone="secondary">{`Žádné problémy. Poslední synchronizace ${last}.`}</AppText>
        ) : null}
        {problems.data.map((problem) => {
          const { title, text, canRetry } = describeProblem(problem);
          return (
            <View key={problem.mutationId} style={{ gap: theme.space[2], paddingBottom: theme.space[3] }}>
              <View accessible>
                <AppText weight="semibold">{title}</AppText>
                <AppText variant="footnote" tone="secondary">
                  {text}
                </AppText>
              </View>
              <View style={{ flexDirection: 'row', gap: theme.space[2] }}>
                {canRetry ? (
                  <Button
                    label="Použít znovu"
                    size="md"
                    variant="secondary"
                    onPress={() => {
                      retryProblem(database.db, problem);
                      requestSync();
                    }}
                  />
                ) : null}
                <Button
                  label="Zahodit"
                  size="md"
                  variant="ghost"
                  onPress={() => discardProblem(database.db, problem.mutationId)}
                />
              </View>
            </View>
          );
        })}
      </View>

      <Button label="Synchronizovat teď" onPress={() => requestSync()} />
      <ListRow title="Diagnostika" onPress={() => router.push('/camp/diagnostics')} />
    </Screen>
  );
}
