import { theme } from '@zdravka/tokens/native';
import { Pressable, Switch, View } from 'react-native';
import { AppText } from './AppText';
import { useColors } from './theme';

/** 03 § Switch: a native switch in a 56 row; tapping the label toggles; applies at once. */
export function SwitchRow({
  label,
  value,
  onChange,
  helper,
}: {
  label: string;
  value: boolean;
  onChange: (value: boolean) => void;
  helper?: string;
}) {
  const colors = useColors();
  return (
    <Pressable
      accessibilityRole="switch"
      accessibilityState={{ checked: value }}
      accessibilityLabel={label}
      accessibilityHint={helper}
      onPress={() => onChange(!value)}
      style={{
        minHeight: theme.size.rowSingle,
        flexDirection: 'row',
        alignItems: 'center',
        gap: theme.space[3],
      }}
    >
      <View style={{ flex: 1 }}>
        <AppText>{label}</AppText>
        {helper ? (
          <AppText variant="footnote" tone="secondary">
            {helper}
          </AppText>
        ) : null}
      </View>
      <Switch
        accessibilityElementsHidden
        importantForAccessibility="no-hide-descendants"
        value={value}
        onValueChange={onChange}
        trackColor={{ true: colors.accentSolid, false: colors.borderStrong }}
      />
    </Pressable>
  );
}
