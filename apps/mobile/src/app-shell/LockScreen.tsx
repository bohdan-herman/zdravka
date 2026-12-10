import { theme } from '@zdravka/tokens/native';
import { Linking, View } from 'react-native';
import { useSafeAreaInsets } from 'react-native-safe-area-context';
import { AppText } from '../ui/AppText';
import { Button } from '../ui/Button';
import { useColors } from '../ui/theme';
import { BlockingScreen } from './StorageGate';

export function Wordmark() {
  return (
    <AppText variant="title1" tone="accent" accessibilityRole="header">
      Zdravka
    </AppText>
  );
}

/** 03 § App lock: canvas with the wordmark, *Zdravka je zamčená*, *Odemknout*. */
export function LockScreen({ failed, onUnlock }: { failed: boolean; onUnlock: () => void }) {
  const colors = useColors();
  const insets = useSafeAreaInsets();
  return (
    <View
      accessibilityViewIsModal
      style={{
        flex: 1,
        backgroundColor: colors.bgCanvas,
        paddingTop: insets.top + theme.space[24],
        paddingBottom: insets.bottom + theme.screenMargin,
        paddingHorizontal: theme.screenMargin,
        gap: theme.space[4],
      }}
    >
      <Wordmark />
      <AppText variant="title3">Zdravka je zamčená</AppText>
      {failed ? (
        <AppText tone="danger" accessibilityLiveRegion="polite">
          Nepodařilo se ověřit. Zkuste to znovu, nebo použijte kód telefonu.
        </AppText>
      ) : null}
      <View style={{ flex: 1 }} />
      <Button label="Odemknout" size="lg" onPress={onUnlock} />
    </View>
  );
}

/** ADR-0012 § 3: no health data on a phone without a screen lock. */
export function NoPasscodeScreen({ onRecheck }: { onRecheck: () => void }) {
  return (
    <BlockingScreen
      title="Nastavte zámek telefonu"
      text="Zdravka ukazuje zdravotní údaje dětí, a proto běží jen na telefonu zamčeném kódem, otiskem prstu nebo obličejem. Nastavte zámek obrazovky a vraťte se."
    >
      <Button label="Otevřít nastavení" variant="secondary" onPress={() => void Linking.openSettings()} />
      <Button label="Zkontrolovat znovu" variant="ghost" onPress={onRecheck} />
    </BlockingScreen>
  );
}
