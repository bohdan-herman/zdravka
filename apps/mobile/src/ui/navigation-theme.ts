import { colorsFor } from '@zdravka/tokens/native';
import { DefaultTheme, type Theme } from 'expo-router';

/**
 * React Navigation theme from the design tokens (02-design-system.md § 9), so
 * headers, screen backgrounds and tints follow light and dark instead of
 * React Navigation's light default.
 */
export function navigationTheme(scheme: 'light' | 'dark'): Theme {
  const colors = colorsFor(scheme);
  return {
    dark: scheme === 'dark',
    colors: {
      primary: colors.accentText,
      background: colors.bgCanvas,
      card: colors.bgCanvas,
      text: colors.textPrimary,
      border: colors.borderSubtle,
      notification: colors.dangerSolid,
    },
    fonts: DefaultTheme.fonts,
  };
}
