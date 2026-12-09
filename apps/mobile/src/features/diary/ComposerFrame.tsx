import { theme } from '@zdravka/tokens/native';
import type { ReactNode } from 'react';
import { Platform, ScrollView, StyleSheet, View } from 'react-native';
import { useSafeAreaInsets } from 'react-native-safe-area-context';
import { useColors } from '../../ui/theme';

/** The composer body with a sticky footer for the consequence line and *Uložit* (A4, A5). */
export function ComposerFrame({ children, footer }: { children: ReactNode; footer: ReactNode }) {
  const colors = useColors();
  const insets = useSafeAreaInsets();
  return (
    <View style={{ flex: 1, backgroundColor: colors.bgCanvas }}>
      <ScrollView
        contentInsetAdjustmentBehavior="automatic"
        automaticallyAdjustKeyboardInsets
        keyboardShouldPersistTaps="handled"
        contentContainerStyle={{ padding: theme.screenMargin, gap: theme.space[4] }}
      >
        {children}
      </ScrollView>
      <View
        style={{
          gap: theme.space[2],
          paddingHorizontal: theme.screenMargin,
          paddingTop: theme.space[3],
          paddingBottom:
            theme.space[3] +
            (Platform.OS === 'android' ? insets.bottom : Math.max(insets.bottom - theme.space[2], 0)),
          borderTopWidth: StyleSheet.hairlineWidth,
          borderTopColor: colors.borderSubtle,
          backgroundColor: colors.bgRaised,
        }}
      >
        {footer}
      </View>
    </View>
  );
}
