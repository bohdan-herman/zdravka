import { theme, type TypeRole } from '@zdravka/tokens/native';
import type { ReactNode } from 'react';
import { Text, type TextProps } from 'react-native';
import { fontStyle, useUiTheme, type FontWeight } from './theme';

export type TextTone =
  | 'primary'
  | 'secondary'
  | 'accent'
  | 'danger'
  | 'info'
  | 'warning'
  | 'success'
  | 'onAccent'
  | 'onDanger'
  | 'onWarning'
  | 'onInfo'
  | 'disabled'
  | 'inverse'
  | 'toastAction';

type Props = Omit<TextProps, 'style'> & {
  /** Defaults to the role's Dynamic Type cap; lower it only for text inside a fixed graphic. */
  maxFontSizeMultiplier?: number | undefined;
  variant?: TypeRole;
  tone?: TextTone;
  weight?: FontWeight;
  tabular?: boolean;
  /** Corrected diary entries stay visible, struck through (US-11). */
  strikethrough?: boolean;
  children: ReactNode;
};

const TITLE_ROLES: readonly TypeRole[] = ['title3', 'title2', 'title1', 'display'];

/** Text in a type role from the design tokens, with the role's Dynamic Type cap. */
export function AppText({
  variant = 'body',
  tone = 'primary',
  weight,
  tabular = false,
  strikethrough = false,
  maxFontSizeMultiplier: maxScale,
  ...props
}: Props) {
  const { colors, fontsLoaded } = useUiTheme();
  const { fontSize, lineHeight, letterSpacing, maxFontSizeMultiplier } = theme.type[variant];
  const color = {
    primary: colors.textPrimary,
    secondary: colors.textSecondary,
    accent: colors.accentText,
    danger: colors.dangerText,
    info: colors.infoText,
    warning: colors.warningText,
    success: colors.successText,
    onAccent: colors.textOnAccent,
    onDanger: colors.textOnDanger,
    onWarning: colors.textOnWarning,
    onInfo: colors.textOnInfo,
    disabled: colors.textDisabled,
    inverse: colors.textInverse,
    toastAction: colors.toastAction,
  }[tone];
  return (
    <Text
      {...props}
      maxFontSizeMultiplier={maxScale ?? maxFontSizeMultiplier}
      style={{
        fontSize,
        lineHeight,
        letterSpacing,
        color,
        ...fontStyle(weight ?? (TITLE_ROLES.includes(variant) ? 'bold' : 'regular'), fontsLoaded),
        ...(tabular ? { fontVariant: ['tabular-nums'] } : {}),
        ...(strikethrough ? { textDecorationLine: 'line-through' } : {}),
      }}
    />
  );
}
