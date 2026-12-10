import { eq, sum } from 'drizzle-orm';
import { useLiveQuery } from 'drizzle-orm/expo-sqlite';
import { useState } from 'react';
import { Alert } from 'react-native';
import { useDatabase } from '../../local-db/database-context';
import type { LocalCamp } from '../../local-db/camps-repo';
import { documentBlobs } from '../../local-db/schema';
import { useSync } from '../../sync/SyncProvider';
import { ListRow } from '../../ui/ListRow';
import { formatBytes } from './bytes';
import { clearDownloadedDocuments, prefetchDocuments } from './documents-repo';
import { PREFETCH_CAP_BYTES } from './prefetch';

/** M6.3 storage counter: *Dokumenty v telefonu: 42 MB z 150 MB*, download now, or clear. */
export function DocumentStorageRow({ camp }: { camp: LocalCamp }) {
  const { database } = useDatabase();
  const { online } = useSync();
  const [busy, setBusy] = useState(false);
  const used =
    Number(
      useLiveQuery(
        database.db
          .select({ total: sum(documentBlobs.byteSize) })
          .from(documentBlobs)
          .where(eq(documentBlobs.campId, camp.id)),
        [camp.id],
      ).data[0]?.total ?? 0,
    ) || 0;

  return (
    <ListRow
      title="Dokumenty v telefonu"
      meta={`${formatBytes(used)} z ${formatBytes(PREFETCH_CAP_BYTES)}${busy ? ' · stahuji…' : ''}`}
      accessibilityHint="Stáhne dokumenty tábora pro práci bez signálu, nebo stažené smaže."
      onPress={() =>
        Alert.alert('Dokumenty v telefonu', 'Stažené dokumenty jsou jen v zašifrované aplikaci.', [
          { text: 'Zavřít', style: 'cancel' },
          {
            text: 'Smazat stažené',
            style: 'destructive',
            onPress: () => clearDownloadedDocuments(database.db, camp.id),
          },
          ...(online
            ? [
                {
                  text: 'Stáhnout teď',
                  onPress: () => {
                    setBusy(true);
                    void prefetchDocuments(database.db, camp.id, {
                      role: camp.role,
                      wifi: false,
                      requested: true,
                    }).finally(() => setBusy(false));
                  },
                },
              ]
            : []),
        ])
      }
    />
  );
}
