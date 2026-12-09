import { theme } from '@zdravka/tokens/native';
import { ShieldAlert } from 'lucide-react-native';
import { ScrollView, View } from 'react-native';
import { useSafeAreaInsets } from 'react-native-safe-area-context';
import { AppText } from '../ui/AppText';
import { useColors } from '../ui/theme';

export const MAX_CONTENT_WIDTH = 560;

type Props = { title: string; text: string; icon?: 'shield' | 'none'; children?: React.ReactNode };

/**
 * Unrecoverable full-screen state rendered by the root layout instead of the
 * navigator (04 § A17, 03 § Error states): no header, left-aligned, 96 below
 * the safe area, scrollable at 200 % text, 560 wide at most on tablets.
 */
export function BlockingScreen({ title, text, icon = 'shield', children }: Props) {
  const colors = useColors();
  const insets = useSafeAreaInsets();
  return (
    <ScrollView
      testID="blocking-screen"
      style={{ flex: 1, backgroundColor: colors.bgCanvas }}
      contentContainerStyle={{
        paddingTop: insets.top + theme.space[24],
        paddingBottom: insets.bottom + theme.screenMargin,
        paddingHorizontal: theme.screenMargin,
      }}
    >
      <View style={{ width: '100%', maxWidth: MAX_CONTENT_WIDTH, gap: theme.space[3] }}>
        {icon === 'shield' ? (
          <ShieldAlert size={theme.space[8]} color={colors.textSecondary} strokeWidth={theme.iconStroke} />
        ) : null}
        <AppText variant="title3" accessibilityRole="header">
          {title}
        </AppText>
        <AppText tone="secondary">{text}</AppText>
        {children ? <View style={{ marginTop: theme.space[3], gap: theme.space[3] }}>{children}</View> : null}
      </View>
    </ScrollView>
  );
}

/** 04 § A17: a build without SQLCipher stores nothing. */
export function StorageGate() {
  return (
    <BlockingScreen
      title="Data v telefonu nelze zašifrovat"
      text="Tato verze aplikace nemá šifrování databáze, a proto zdravotní záznamy neukládá. Nainstalujte aktuální verzi aplikace."
    />
  );
}
