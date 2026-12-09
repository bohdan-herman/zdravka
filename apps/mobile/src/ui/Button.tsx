import { theme } from '@zdravka/tokens/native';
import type { ReactNode } from 'react';
import { ActivityIndicator, Pressable, View } from 'react-native';
import { AppText, type TextTone } from './AppText';
import { useColors } from './theme';

type Variant = 'primary' | 'secondary' | 'danger' | 'ghost';

type Props = {
  label: string;
  onPress: () => void;
  variant?: Variant;
  size?: 'lg' | 'md';
  /** Shows a spinner and the gerund label (*Ukládám*); the button keeps its width. */
  busyLabel?: string;
  busy?: boolean;
  disabled?: boolean;
  icon?: ReactNode;
  accessibilityHint?: string;
};

/** Buttons per 03-components.md § Buttons: pressed = darker fill, no scale. */
export function Button({
  label,
  onPress,
  variant = 'primary',
  size = 'md',
  busy = false,
  busyLabel,
  disabled = false,
  icon,
  accessibilityHint,
}: Props) {
  const colors = useColors();
  const inactive = disabled || busy;
  const fills: Record<Variant, [string, string]> = {
    primary: [colors.accentSolid, colors.accentSolidHover],
    secondary: [colors.bgControl, colors.bgControlPressed],
    danger: [colors.dangerSolid, colors.dangerStrong],
    ghost: ['transparent', colors.bgControl],
  };
  const tones: Record<Variant, TextTone> = {
    primary: 'onAccent',
    secondary: 'primary',
    danger: 'onDanger',
    ghost: 'accent',
  };
  const [fill, pressedFill] = fills[variant];
  return (
    <Pressable
      accessibilityRole="button"
      accessibilityLabel={busy && busyLabel ? busyLabel : label}
      accessibilityHint={accessibilityHint}
      accessibilityState={{ disabled: inactive, busy }}
      disabled={inactive}
      onPress={onPress}
      style={({ pressed }) => ({
        minHeight: size === 'lg' ? theme.size.targetPrimary : theme.size.targetMin,
        borderRadius: theme.radius.md,
        paddingHorizontal: theme.space[4],
        flexDirection: 'row',
        alignItems: 'center',
        justifyContent: 'center',
        gap: theme.space[2],
        backgroundColor: disabled ? colors.bgControl : pressed ? pressedFill : fill,
      })}
    >
      {busy ? (
        <ActivityIndicator
          color={
            variant === 'primary'
              ? colors.textOnAccent
              : variant === 'danger'
                ? colors.textOnDanger
                : colors.textPrimary
          }
        />
      ) : icon ? (
        <View>{icon}</View>
      ) : null}
      <AppText weight="semibold" tone={disabled ? 'disabled' : tones[variant]}>
        {busy && busyLabel ? busyLabel : label}
      </AppText>
    </Pressable>
  );
}
