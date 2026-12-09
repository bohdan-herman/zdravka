import { theme, type ThemeColors } from '@zdravka/tokens/native';
import { DefaultTheme, type Theme } from 'expo-router';

/**
 * React Navigation theme from the design tokens (02-design-system.md § 9), so
 * headers, screen backgrounds and tints follow light, dark and more contrast,
 * and header titles use Atkinson Hyperlegible Next once it has loaded.
 */
export function navigationTheme(scheme: 'light' | 'dark', colors: ThemeColors, fontsLoaded: boolean): Theme {
  const family = (weight: 'regular' | 'semibold' | 'bold', fallback: Theme['fonts']['regular']) =>
    fontsLoaded ? { fontFamily: theme.fontFamily[weight], fontWeight: 'normal' as const } : fallback;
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
    fonts: {
      regular: family('regular', DefaultTheme.fonts.regular),
      medium: family('semibold', DefaultTheme.fonts.medium),
      bold: family('bold', DefaultTheme.fonts.bold),
      heavy: family('bold', DefaultTheme.fonts.heavy),
    },
  };
}

/**
 * Colours of a native header search bar. React Navigation does not theme it:
 * on Android the search and close icons stay black, invisible on the dark
 * header, so every search bar takes these from the tokens.
 */
export function searchBarColors(colors: ThemeColors) {
  return {
    headerIconColor: colors.textPrimary,
    textColor: colors.textPrimary,
    hintTextColor: colors.textSecondary,
    tintColor: colors.accentText,
  } as const;
}
