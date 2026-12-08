import { theme } from '@zdravka/tokens/native';
import { Text, View } from 'react-native';
import { useColors } from '../../ui/theme';

/**
 * Persistent notice of the unencrypted demo mode in Expo Go (ADR-0012 § 1a,
 * copy from docs/design/05-native-platforms.md § 5). Not dismissible.
 */
export function DemoModeBanner() {
  const colors = useColors();
  const { fontSize, lineHeight, maxFontSizeMultiplier } = theme.type.footnote;
  return (
    <View
      accessible
      accessibilityRole="summary"
      style={{
        backgroundColor: colors.infoSubtle,
        borderRadius: theme.radius.sm,
        paddingVertical: theme.space[2],
        paddingHorizontal: theme.space[3],
        gap: theme.space[1],
      }}
    >
      <Text
        maxFontSizeMultiplier={maxFontSizeMultiplier}
        style={{ fontSize, lineHeight, color: colors.infoText, fontWeight: '600' }}
      >
        Nešifrovaný demo režim
      </Text>
      <Text
        maxFontSizeMultiplier={maxFontSizeMultiplier}
        style={{ fontSize, lineHeight, color: colors.infoText }}
      >
        Na iPhonu v Expo Go není databáze v telefonu šifrovaná. Ukázka používá jen smyšlená data.
      </Text>
    </View>
  );
}
