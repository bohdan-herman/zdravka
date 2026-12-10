import { View } from 'react-native';
import { useDatabase } from '../../local-db/database-context';
import type { LocalDatabase } from '../../local-db/open-database';
import { InfoRow } from '../../ui/InfoRow';
import { Notice } from '../../ui/Notice';
import { Screen } from '../../ui/Screen';
import { useDiagnostics, type ServerState, type SessionState } from './useDiagnostics';

function databaseText(database: LocalDatabase): string {
  return database.mode === 'encrypted'
    ? `Šifrovaná (SQLCipher ${(database.cipherVersion ?? '').replace(/\s*community$/, '')})`
    : 'Nešifrovaná (Expo Go)';
}

function serverText(state: ServerState): string {
  switch (state.status) {
    case 'not-configured':
      return 'Adresa serveru není nastavená';
    case 'checking':
      return 'Ověřuji…';
    case 'online':
      return `Dostupný · verze ${state.version}`;
    case 'unreachable':
      return 'Nedostupný. Zkontrolujte připojení.';
  }
}

function sessionText(state: SessionState): string {
  switch (state.status) {
    case 'checking':
      return 'Ověřuji…';
    case 'signed-out':
      return 'Nepřihlášeno';
    case 'signed-in':
      return 'Přihlášeno';
  }
}

/**
 * *Tábor → Diagnostika* (04 § A13): storage mode, environment, server,
 * session; the route adds the camp's sync rows as `children`.
 */
export function DiagnosticsScreen({ children }: { children?: React.ReactNode }) {
  const { database } = useDatabase();
  const { isExpoGo, server, session } = useDiagnostics();
  return (
    <Screen testID="diagnostics-scroll">
      {database.mode === 'demo-unencrypted' ? <Notice variant="unencrypted" /> : null}
      <View>
        <InfoRow label="Databáze v telefonu" value={databaseText(database)} />
        <InfoRow label="Prostředí" value={isExpoGo ? 'Expo Go' : 'Samostatná aplikace'} />
        <InfoRow label="Server" value={serverText(server)} />
        <InfoRow label="Přihlášení zařízení" value={sessionText(session)} />
        {children}
      </View>
    </Screen>
  );
}
