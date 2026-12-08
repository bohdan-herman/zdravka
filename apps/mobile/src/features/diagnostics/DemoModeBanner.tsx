import { theme } from '@zdravka/tokens/native';
import { Text, View } from 'react-native';
import { useColors } from '../../ui/theme';

/**
 * Persistent notice of the unencrypted demo mode in Expo Go on either platform
 * (ADR-0012 § 1a; the *Nešifrovaný demo režim* variant of the demo notice in
 * docs/design/03-components.md). Not dismissible.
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
        V Expo Go není databáze v telefonu šifrovaná. Ukázka používá jen smyšlená data.
      </Text>
    </View>
  );
}
