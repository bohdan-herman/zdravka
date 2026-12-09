import { theme } from '@zdravka/tokens/native';
import { eq } from 'drizzle-orm';
import { useLiveQuery } from 'drizzle-orm/expo-sqlite';
import { useState } from 'react';
import { Alert, View } from 'react-native';
import { staffApi } from '../../api/staff';
import { useDatabase } from '../../local-db/database-context';
import type { LocalCamp } from '../../local-db/camps-repo';
import { camps, children, diaryEntries } from '../../local-db/schema';
import { useSync } from '../../sync/SyncProvider';
import { AppText } from '../../ui/AppText';
import { Button } from '../../ui/Button';
import { Callout } from '../../ui/Callout';
import { czPlural, formatInstant, todayIn } from '../../ui/format';
import { Screen } from '../../ui/Screen';
import { reportCounts } from './report-stats';

/**
 * 04 § A14 — *Zprávy pro rodiče* (US-19), medic only, online. Parents
 * open the report on the same link after entering the child's birth date.
 */
export function PublishReportsScreen({ camp }: { camp: LocalCamp }) {
  const { database } = useDatabase();
  const { online, requestSync } = useSync();
  const db = database.db;
  const kids = useLiveQuery(
    db.select({ id: children.id }).from(children).where(eq(children.campId, camp.id)),
    [camp.id],
  ).data;
  const entries = useLiveQuery(
    db
      .select({
        childId: diaryEntries.childId,
        kind: diaryEntries.kind,
        parentVisible: diaryEntries.parentVisible,
      })
      .from(diaryEntries)
      .where(eq(diaryEntries.campId, camp.id)),
    [camp.id],
  ).data;
  const [busy, setBusy] = useState(false);
  const [failed, setFailed] = useState(false);
  const counts = reportCounts(kids, entries);
  const ended = todayIn(camp.timezone) >= camp.endsOn;

  async function publish() {
    setBusy(true);
    setFailed(false);
    try {
      const { reportsPublishedAt } = await staffApi.publishReports(camp.id);
      db.update(camps).set({ reportsPublishedAt }).where(eq(camps.id, camp.id)).run();
      requestSync();
    } catch {
      setFailed(true);
    } finally {
      setBusy(false);
    }
  }

  function confirm() {
    Alert.alert(
      'Zveřejnit zprávy?',
      `Rodiče ${czPlural(counts.reports, 'dítěte', 'dětí', 'dětí')} uvidí zprávu na svém odkazu.`,
      [
        { text: 'Zrušit', style: 'cancel' },
        { text: 'Zveřejnit', onPress: () => void publish() },
      ],
    );
  }

  return (
    <Screen>
      <AppText>Zprávy uvidí rodiče na stejném odkazu po zadání data narození dítěte.</AppText>
      <AppText tone="secondary" tabular>
        {`${czPlural(counts.reports, 'zpráva', 'zprávy', 'zpráv')} · ${counts.withTick} s klíštětem · ${counts.withFollowUp} s kontrolou po táboře`}
      </AppText>
      {camp.reportsPublishedAt ? (
        <Callout
          variant="info"
          title={`Zveřejněno ${formatInstant(camp.reportsPublishedAt, camp.timezone)}`}
        />
      ) : (
        <View style={{ gap: theme.space[2] }}>
          {!ended ? <Callout variant="info" title="Zprávy jde zveřejnit poslední den tábora." /> : null}
          {!online ? <Callout variant="info" title="Zveřejnění potřebuje signál." /> : null}
          {failed ? (
            <Callout variant="danger" title="Zprávy se nepodařilo zveřejnit. Zkuste to znovu." />
          ) : null}
          <Button
            label="Zveřejnit zprávy"
            busy={busy}
            busyLabel="Zveřejňuji"
            disabled={!online || !ended}
            onPress={confirm}
          />
        </View>
      )}
    </Screen>
  );
}
