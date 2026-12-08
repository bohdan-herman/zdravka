import { theme } from '@zdravka/tokens/native';
import { Pressable, ScrollView, Text, View } from 'react-native';
import { useSafeAreaInsets } from 'react-native-safe-area-context';
import { AppText } from '../../ui/AppText';
import { useColors } from '../../ui/theme';
import { DemoModeBanner } from './DemoModeBanner';
import { StatusRow } from './StatusRow';
import { useDiagnostics, type DatabaseState, type ServerState, type SessionState } from './useDiagnostics';

function databaseText(state: DatabaseState): string {
  switch (state.status) {
    case 'opening':
      return 'Otevírám…';
    case 'failed':
      return 'Nepodařilo se otevřít';
    case 'blocked':
      return 'Zablokováno: chybí šifrování';
    case 'ready':
      return state.mode === 'encrypted'
        ? `Šifrovaná (SQLCipher ${state.cipherVersion ?? ''})`
        : 'Nešifrovaná (Expo Go)';
  }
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
      return 'Nedostupný';
  }
}

function sessionText(state: SessionState): string {
  switch (state.status) {
    case 'checking':
      return 'Ověřuji…';
    case 'signed-out':
      return 'Nepřihlášeno';
    case 'signing-in':
      return 'Přihlašuji…';
    case 'signed-in':
      return 'Přihlášeno';
    case 'failed':
      return 'Přihlášení se nepovedlo';
  }
}

/** Shown instead of the app when a build lacks SQLCipher (ADR-0012): nothing is stored in plaintext. */
function StorageBlocked() {
  const colors = useColors();
  return (
    <View
      style={{
        flex: 1,
        justifyContent: 'center',
        gap: theme.space[3],
        padding: theme.screenMargin,
        backgroundColor: colors.bgCanvas,
      }}
    >
      <AppText variant="title2" accessibilityRole="header">
        Data v telefonu nelze zašifrovat
      </AppText>
      <AppText tone="secondary">
        Tato verze aplikace nemá šifrování databáze, a proto zdravotní záznamy neukládá. Nainstalujte aktuální
        verzi aplikace.
      </AppText>
    </View>
  );
}

export function DiagnosticsScreen() {
  const colors = useColors();
  const insets = useSafeAreaInsets();
  const { isExpoGo, database, server, session, signIn, canSignIn } = useDiagnostics();

  if (database.status === 'blocked') return <StorageBlocked />;

  const signInDisabled = !canSignIn || session.status === 'signing-in' || session.status === 'signed-in';
  const { fontSize, lineHeight, maxFontSizeMultiplier } = theme.type.body;

  return (
    <ScrollView
      testID="diagnostics-scroll"
      // iOS 26 headers are translucent: let the system inset the content below them.
      contentInsetAdjustmentBehavior="automatic"
      style={{ backgroundColor: colors.bgCanvas }}
      contentContainerStyle={{
        padding: theme.screenMargin,
        // Android draws edge to edge: keep the last element above the navigation bar.
        paddingBottom: theme.screenMargin + insets.bottom,
        gap: theme.space[4],
      }}
    >
      {database.status === 'ready' && database.mode === 'demo-unencrypted' ? <DemoModeBanner /> : null}
      <View>
        <StatusRow label="Lokální databáze" value={databaseText(database)} />
        <StatusRow label="Prostředí" value={isExpoGo ? 'Expo Go' : 'Vlastní build'} />
        <StatusRow label="Server" value={serverText(server)} />
        <StatusRow label="Přihlášení zařízení" value={sessionText(session)} />
      </View>
      <Pressable
        accessibilityRole="button"
        accessibilityState={{ disabled: signInDisabled }}
        disabled={signInDisabled}
        onPress={signIn}
        style={({ pressed }) => ({
          minHeight: theme.size.targetPrimary,
          borderRadius: theme.radius.md,
          alignItems: 'center',
          justifyContent: 'center',
          paddingHorizontal: theme.space[4],
          backgroundColor: signInDisabled
            ? colors.bgControl
            : pressed
              ? colors.accentSolidHover
              : colors.accentSolid,
        })}
      >
        <Text
          maxFontSizeMultiplier={maxFontSizeMultiplier}
          style={{
            fontSize,
            lineHeight,
            fontWeight: '600',
            color: signInDisabled ? colors.textDisabled : colors.textOnAccent,
          }}
        >
          Přihlásit zařízení
        </Text>
      </Pressable>
    </ScrollView>
  );
}
