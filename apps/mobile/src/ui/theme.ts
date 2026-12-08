import { colorsFor, type ThemeColors } from '@zdravka/tokens/native';
import { useColorScheme } from 'react-native';

/** Colour roles for the current system scheme (02-design-system.md § 9). */
export function useColors(): ThemeColors {
  return colorsFor(useColorScheme() === 'dark' ? 'dark' : 'light');
}
