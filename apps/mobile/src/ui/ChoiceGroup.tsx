import { theme } from '@zdravka/tokens/native';
import { Check } from 'lucide-react-native';
import { Pressable, View } from 'react-native';
import { AppText } from './AppText';
import { useColors } from './theme';

type Option<T extends string> = { value: T; label: string };

type Props<T extends string> = {
  label: string;
  options: readonly Option<T>[];
  value: T;
  onChange: (value: T) => void;
  layout?: 'segmented' | 'list';
  /** The label is still announced; hide it where the context names the choice (front/back). */
  labelHidden?: boolean;
};

/**
 * One choice from a few (03 § Radio group / Segmented control). Segmented for
 * two or three short options, a list of radio rows otherwise.
 */
export function ChoiceGroup<T extends string>({
  label,
  options,
  value,
  onChange,
  layout = 'list',
  labelHidden = false,
}: Props<T>) {
  const colors = useColors();
  return (
    <View accessibilityRole="radiogroup" accessibilityLabel={label} style={{ gap: theme.space[2] }}>
      {labelHidden ? null : <AppText weight="semibold">{label}</AppText>}
      <View
        style={
          layout === 'segmented'
            ? {
                flexDirection: 'row',
                backgroundColor: colors.bgControl,
                borderRadius: theme.radius.md,
                padding: theme.space[1],
              }
            : { gap: theme.space[1] }
        }
      >
        {options.map((option) => {
          const selected = option.value === value;
          return (
            <Pressable
              key={option.value}
              accessibilityRole="radio"
              accessibilityState={{ selected }}
              accessibilityLabel={option.label}
              onPress={() => onChange(option.value)}
              style={({ pressed }) =>
                layout === 'segmented'
                  ? {
                      flex: 1,
                      minHeight: theme.size.targetMin - theme.space[2],
                      borderRadius: theme.radius.sm,
                      alignItems: 'center',
                      justifyContent: 'center',
                      backgroundColor: selected
                        ? colors.bgSegmentSelected
                        : pressed
                          ? colors.bgControlPressed
                          : 'transparent',
                    }
                  : {
                      minHeight: theme.size.targetMin,
                      flexDirection: 'row',
                      alignItems: 'center',
                      gap: theme.space[3],
                      paddingHorizontal: theme.space[2],
                      borderRadius: theme.radius.sm,
                      backgroundColor: pressed ? colors.bgControl : 'transparent',
                    }
              }
            >
              {layout === 'list' ? (
                <View style={{ width: theme.size.iconLg }}>
                  {selected ? (
                    <Check
                      size={theme.size.iconMd}
                      color={colors.accentText}
                      strokeWidth={theme.iconStroke}
                    />
                  ) : null}
                </View>
              ) : null}
              <AppText weight={selected ? 'semibold' : 'regular'}>{option.label}</AppText>
            </Pressable>
          );
        })}
      </View>
    </View>
  );
}
