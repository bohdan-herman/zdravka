import type { LocalCamp } from '../../local-db/camps-repo';
import { formatInstant } from '../../ui/format';
import { InfoRow } from '../../ui/InfoRow';
import { useSyncDiagnostics } from './useSyncDiagnostics';

/** Diagnostika rows since M2: outbox size, last sync, cursor (04 § A13). */
export function SyncDiagnosticsRows({ camp }: { camp: LocalCamp }) {
  const sync = useSyncDiagnostics(camp.id);
  return (
    <>
      <InfoRow label="Čeká na odeslání" value={sync.outbox === 0 ? 'nic' : String(sync.outbox)} />
      <InfoRow
        label="Poslední synchronizace"
        value={sync.lastSyncAt ? formatInstant(sync.lastSyncAt, camp.timezone) : 'zatím neproběhla'}
      />
      <InfoRow label="Pozice synchronizace" value={`${sync.cursor} · epocha ${sync.epoch}`} />
    </>
  );
}
