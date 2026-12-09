import { theme } from '@zdravka/tokens/native';
import { eq } from 'drizzle-orm';
import { useLiveQuery } from 'drizzle-orm/expo-sqlite';
import { Image } from 'expo-image';
import { usePreventScreenCapture } from 'expo-screen-capture';
import { Stack } from 'expo-router';
import { useState } from 'react';
import { ScrollView, View } from 'react-native';
import { useDatabase } from '../../local-db/database-context';
import type { LocalCamp } from '../../local-db/camps-repo';
import { childDocuments, documentBlobs } from '../../local-db/schema';
import { useSync } from '../../sync/SyncProvider';
import { AppText } from '../../ui/AppText';
import { Button } from '../../ui/Button';
import { Callout } from '../../ui/Callout';
import { dataUri, formatBytes } from './bytes';
import { DOCUMENT_KIND_LABEL } from './document-labels';
import { DocumentIntegrityError, downloadDocument } from './documents-repo';

/**
 * 03 § File capture viewer: full screen with pinch zoom, `FLAG_SECURE` on
 * Android (screenshots and recording blocked), no share button. Works
 * offline for documents already on the device.
 */
export function DocumentViewer({ camp, documentId }: { camp: LocalCamp; documentId: string }) {
  usePreventScreenCapture();
  const { database } = useDatabase();
  const { online } = useSync();
  const db = database.db;
  const doc = useLiveQuery(db.select().from(childDocuments).where(eq(childDocuments.id, documentId)), [
    documentId,
  ]).data[0];
  const blob = useLiveQuery(db.select().from(documentBlobs).where(eq(documentBlobs.id, documentId)), [
    documentId,
  ]).data[0];
  const [failed, setFailed] = useState<'network' | 'integrity' | null>(null);
  const [busy, setBusy] = useState(false);

  if (!doc) return null;
  const title = DOCUMENT_KIND_LABEL[doc.kind] ?? 'Dokument';

  async function download() {
    setBusy(true);
    setFailed(null);
    try {
      await downloadDocument(db, camp.id, documentId);
    } catch (error) {
      setFailed(error instanceof DocumentIntegrityError ? 'integrity' : 'network');
    } finally {
      setBusy(false);
    }
  }

  return (
    <View style={{ flex: 1 }}>
      <Stack.Screen options={{ title }} />
      {blob ? (
        doc.contentType === 'application/pdf' ? (
          <View style={{ padding: theme.screenMargin, gap: theme.space[2] }}>
            <AppText>{`PDF · ${formatBytes(blob.byteSize)}`}</AppText>
            <AppText tone="secondary">
              PDF zatím aplikace neumí zobrazit; je uložené v zašifrovaném telefonu.
            </AppText>
          </View>
        ) : (
          <ScrollView
            maximumZoomScale={4}
            minimumZoomScale={1}
            contentContainerStyle={{ flexGrow: 1 }}
            centerContent
          >
            <Image
              source={{ uri: dataUri(blob.bytes, doc.contentType) }}
              contentFit="contain"
              cachePolicy="none"
              style={{ flex: 1, minHeight: 480 }}
              accessibilityLabel={title}
            />
          </ScrollView>
        )
      ) : (
        <View style={{ padding: theme.screenMargin, gap: theme.space[3] }}>
          <AppText>{`Dokument není v telefonu (${formatBytes(doc.byteSize)}).`}</AppText>
          {failed === 'network' ? (
            <Callout variant="warning" title="Dokument se nestáhl. Zkusíme to znovu na Wi-Fi." />
          ) : failed === 'integrity' ? (
            <Callout variant="danger" title="Stažený soubor nesouhlasí s originálem">
              Telefon ho neuložil. Zkuste ho stáhnout znovu; když se to opakuje, napište nám.
            </Callout>
          ) : null}
          <Button
            label="Stáhnout"
            busy={busy}
            busyLabel="Stahuji"
            disabled={!online}
            onPress={() => void download()}
          />
          {!online ? <AppText tone="secondary">Ke stažení je potřeba signál.</AppText> : null}
        </View>
      )}
    </View>
  );
}
