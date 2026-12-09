import { theme } from '@zdravka/tokens/native';
import { useState, type Ref } from 'react';
import { TextInput, View, type TextInputInstance, type TextInputProps } from 'react-native';
import { AppText } from './AppText';
import { fontStyle, useUiTheme } from './theme';

type Props = Omit<TextInputProps, 'style' | 'value' | 'onChangeText'> & {
  label: string;
  value: string;
  onChangeText: (value: string) => void;
  helper?: string | undefined;
  /** `info` for *od rodiče* on a value prefilled from a parent (04 § A9). */
  helperTone?: 'secondary' | 'info';
  error?: string | null | undefined;
  /** For moving focus to the first invalid field on a blocked save (03 § Text field). */
  ref?: Ref<TextInputInstance>;
};

/**
 * Text field per 03-components.md: label, 56 high field, helper or error
 * under it. Errors appear after leaving the field or on submit, never while
 * typing a new value (the caller decides when `error` is set).
 */
export function TextField({
  label,
  value,
  onChangeText,
  helper,
  helperTone = 'secondary',
  error,
  multiline,
  ref,
  ...props
}: Props) {
  const { colors, fontsLoaded } = useUiTheme();
  const [focused, setFocused] = useState(false);
  const { fontSize, lineHeight, maxFontSizeMultiplier } = theme.type.body;
  return (
    <View style={{ gap: theme.space[1] }}>
      <AppText weight="semibold">{label}</AppText>
      <TextInput
        {...props}
        ref={ref}
        accessibilityLabel={label}
        accessibilityHint={error ?? helper}
        value={value}
        onChangeText={onChangeText}
        multiline={multiline}
        maxFontSizeMultiplier={maxFontSizeMultiplier}
        placeholderTextColor={colors.textTertiary}
        onFocus={(event) => {
          setFocused(true);
          props.onFocus?.(event);
        }}
        onBlur={(event) => {
          setFocused(false);
          props.onBlur?.(event);
        }}
        style={{
          minHeight: multiline ? theme.size.targetPrimary * 2 : theme.size.targetPrimary,
          borderRadius: theme.radius.md,
          backgroundColor: colors.bgRaised,
          borderWidth: error || focused ? theme.borderWidth.focus : theme.borderWidth.control,
          borderColor: error ? colors.dangerSolid : focused ? colors.focusRing : colors.borderStrong,
          paddingHorizontal: theme.space[4],
          paddingVertical: theme.space[3],
          fontSize,
          lineHeight,
          color: colors.textPrimary,
          textAlignVertical: multiline ? 'top' : 'center',
          ...fontStyle('regular', fontsLoaded),
        }}
      />
      {error ? (
        <AppText variant="footnote" tone="danger" weight="semibold" accessibilityLiveRegion="polite">
          {error}
        </AppText>
      ) : helper ? (
        <AppText variant="footnote" tone={helperTone}>
          {helper}
        </AppText>
      ) : null}
    </View>
  );
}
