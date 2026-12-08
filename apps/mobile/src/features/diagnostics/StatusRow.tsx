import { theme } from '@zdravka/tokens/native';
import { View } from 'react-native';
import { AppText } from '../../ui/AppText';
import { useColors } from '../../ui/theme';

export function StatusRow({ label, value }: { label: string; value: string }) {
  const colors = useColors();
  return (
    <View
      accessible
      style={{
        minHeight: theme.size.rowDouble,
        justifyContent: 'center',
        paddingVertical: theme.space[2],
        borderBottomWidth: 1,
        borderBottomColor: colors.borderSubtle,
      }}
    >
      <AppText variant="footnote" tone="secondary">
        {label}
      </AppText>
      <AppText>{value}</AppText>
    </View>
  );
}
