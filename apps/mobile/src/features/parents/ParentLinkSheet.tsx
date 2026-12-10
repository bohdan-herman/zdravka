import type { ParentLinkDto } from '@zdravka/contracts';
import { theme } from '@zdravka/tokens/native';
import { and, desc, eq } from 'drizzle-orm';
import { useLiveQuery } from 'drizzle-orm/expo-sqlite';
import { useState } from 'react';
import { Alert, Share, View } from 'react-native';
import { staffApi } from '../../api/staff';
import { useDatabase } from '../../local-db/database-context';
import type { LocalCamp } from '../../local-db/camps-repo';
import { children, parentLinks, parentSubmissions } from '../../local-db/schema';
import { useSync } from '../../sync/SyncProvider';
import { AppText } from '../../ui/AppText';
import { Button } from '../../ui/Button';
import { Callout } from '../../ui/Callout';
import { Screen } from '../../ui/Screen';
import { linkStatus, REPORT_LOCKED_NOTE, shareMessage } from './link-status';

/**
 * 04 § A10 — *Odkaz pro rodiče* (US-13). Creating needs the server (the
 * token exists only in this answer and in the parent's URL); the status
 * comes from sync. A new link replaces the old one.
 */
export function ParentLinkSheet({ camp, childId }: { camp: LocalCamp; childId: string }) {
  const { database } = useDatabase();
  const { online, requestSync } = useSync();
  const db = database.db;
  const child = useLiveQuery(
    db.select({ firstName: children.firstName }).from(children).where(eq(children.id, childId)),
    [childId],
  ).data[0];
  const link = useLiveQuery(
    db
      .select()
      .from(parentLinks)
      .where(eq(parentLinks.childId, childId))
      .orderBy(desc(parentLinks.createdAt))
      .limit(1),
    [childId],
  ).data[0];
  const submitted = useLiveQuery(
    db
      .select({ kind: parentSubmissions.kind, submittedAt: parentSubmissions.submittedAt })
      .from(parentSubmissions)
      .where(and(eq(parentSubmissions.childId, childId), eq(parentSubmissions.campId, camp.id))),
    [childId, camp.id],
  ).data;
  const [created, setCreated] = useState<ParentLinkDto | null>(null);
  const [busy, setBusy] = useState(false);
  const [failed, setFailed] = useState(false);

  const latest = (kind: 'questionnaire' | 'declaration') =>
    submitted
      .filter((row) => row.kind === kind)
      .map((row) => row.submittedAt)
      .sort()
      .at(-1) ?? null;
  const active = link && link.revokedAt === null;

  async function create() {
    setBusy(true);
    setFailed(false);
    try {
      const dto = await staffApi.createParentLink(camp.id, childId);
      setCreated(dto);
      requestSync();
      await Share.share({ message: shareMessage(child?.firstName ?? '', camp.name, dto.url) });
    } catch {
      setFailed(true);
    } finally {
      setBusy(false);
    }
  }

  function replace() {
    Alert.alert('Zrušit a vytvořit nový odkaz?', 'Starý odkaz přestane fungovat. Rodičům pošlete nový.', [
      { text: 'Ponechat', style: 'cancel' },
      { text: 'Vytvořit nový', style: 'destructive', onPress: () => void create() },
    ]);
  }

  return (
    <Screen>
      <AppText>
        Rodič vyplní zdravotní dotazník a v den odjezdu podepíše prohlášení. Odkaz je jen pro toto dítě.
      </AppText>
      <AppText tone="secondary">
        {linkStatus({
          link: link ?? null,
          questionnaireAt: latest('questionnaire'),
          declarationAt: latest('declaration'),
        })}
      </AppText>
      {active && link.reportLockedAt ? <Callout variant="warning" title={REPORT_LOCKED_NOTE} /> : null}
      {!online ? <Callout variant="info" title="Odkaz se vytváří na serveru, potřebuje signál." /> : null}
      {failed ? <Callout variant="danger" title="Odkaz se nepodařilo vytvořit. Zkuste to znovu." /> : null}
      <View style={{ gap: theme.space[2] }}>
        {created ? (
          <Button
            label="Sdílet odkaz"
            onPress={() =>
              void Share.share({ message: shareMessage(child?.firstName ?? '', camp.name, created.url) })
            }
          />
        ) : (
          <Button
            label={active ? 'Zrušit a vytvořit nový' : 'Vytvořit a sdílet odkaz'}
            variant={active ? 'secondary' : 'primary'}
            busy={busy}
            busyLabel="Vytvářím"
            disabled={!online}
            onPress={active ? replace : () => void create()}
          />
        )}
        {active && !created ? (
          <AppText variant="footnote" tone="secondary">
            Odkaz se ukáže jen při vytvoření. Když ho rodič ztratí, vytvořte nový.
          </AppText>
        ) : null}
      </View>
    </Screen>
  );
}
