import { theme } from '@zdravka/tokens/native';
import { Check } from 'lucide-react-native';
import type { Ref } from 'react';
import { Pressable, View, type ViewInstance } from 'react-native';
import { AppText } from './AppText';
import { useColors } from './theme';

type Option<T extends string> = { value: T; label: string };

type Props<T extends string> = {
  label: string;
  options: readonly Option<T>[];
  /** `null` = nothing chosen yet: a decision a person must make starts empty (04 § A3). */
  value: T | null;
  onChange: (value: T) => void;
  layout?: 'segmented' | 'list';
  /** The label is still announced; hide it where the context names the choice (front/back). */
  labelHidden?: boolean;
  /** Shown under the label after a blocked save (03 § Text field validation). */
  error?: string | null | undefined;
  /** On the first option, so a blocked save can move screen-reader focus into the group. */
  focusRef?: Ref<ViewInstance>;
};

/**
 * One choice from a few (03 § Radio group / Segmented control). Segmented for
 * two or three short options — in-screen tabs, so `tablist`/`tab` with
 * `selected` — and a list of radio rows otherwise, announced from `checked`
 * (VoiceOver and TalkBack read a radio's state from `checked`, not `selected`).
 */
export function ChoiceGroup<T extends string>({
  label,
  options,
  value,
  onChange,
  layout = 'list',
  labelHidden = false,
  error,
  focusRef,
}: Props<T>) {
  const colors = useColors();
  const segmented = layout === 'segmented';
  return (
    <View
      accessibilityRole={segmented ? 'tablist' : 'radiogroup'}
      accessibilityLabel={label}
      style={{ gap: theme.space[2] }}
    >
      {labelHidden ? null : <AppText weight="semibold">{label}</AppText>}
      {error ? (
        <AppText variant="footnote" tone="danger" weight="semibold">
          {error}
        </AppText>
      ) : null}
      <View
        style={
          segmented
            ? {
                flexDirection: 'row',
                backgroundColor: colors.bgControl,
                borderRadius: theme.radius.md,
                padding: theme.space[1],
              }
            : { gap: theme.space[1] }
        }
      >
        {options.map((option, index) => {
          const selected = option.value === value;
          return (
            <Pressable
              key={option.value}
              ref={index === 0 ? focusRef : undefined}
              accessibilityRole={segmented ? 'tab' : 'radio'}
              accessibilityState={segmented ? { selected } : { checked: selected }}
              accessibilityLabel={option.label}
              accessibilityHint={index === 0 && error ? error : undefined}
              onPress={() => onChange(option.value)}
              style={({ pressed }) =>
                segmented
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
              {segmented ? null : (
                <View style={{ width: theme.size.iconLg }}>
                  {selected ? (
                    <Check
                      size={theme.size.iconMd}
                      color={colors.accentText}
                      strokeWidth={theme.iconStroke}
                    />
                  ) : null}
                </View>
              )}
              <AppText weight={selected ? 'semibold' : 'regular'}>{option.label}</AppText>
            </Pressable>
          );
        })}
      </View>
    </View>
  );
}
