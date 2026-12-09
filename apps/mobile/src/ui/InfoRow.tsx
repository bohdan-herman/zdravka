import { theme } from '@zdravka/tokens/native';
import { StyleSheet, View } from 'react-native';
import { AppText } from './AppText';
import { useColors } from './theme';

/** Read-only two-line row (04 § A13 Diagnostika): label footnote, value body, one accessibility element. */
export function InfoRow({ label, value }: { label: string; value: string }) {
  const colors = useColors();
  return (
    <View
      accessible
      accessibilityLabel={`${label}, ${value}`}
      style={{
        minHeight: theme.size.rowDouble,
        justifyContent: 'center',
        paddingVertical: theme.space[2],
        borderBottomWidth: StyleSheet.hairlineWidth,
        borderBottomColor: colors.borderSubtle,
      }}
    >
      <AppText variant="footnote" tone="secondary">
        {label}
      </AppText>
      <AppText tabular selectable>
        {value}
      </AppText>
    </View>
  );
}
