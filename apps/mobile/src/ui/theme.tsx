import { colorsFor, theme, type ThemeColors } from '@zdravka/tokens/native';
import { createContext, useContext, useEffect, useMemo, useState, type ReactNode } from 'react';
import { AccessibilityInfo, Platform, useColorScheme, type TextStyle } from 'react-native';

export type FontWeight = 'regular' | 'semibold' | 'bold';

type UiTheme = { scheme: 'light' | 'dark'; colors: ThemeColors; fontsLoaded: boolean };

const UiThemeContext = createContext<UiTheme>({
  scheme: 'light',
  colors: colorsFor('light'),
  fontsLoaded: false,
});

/**
 * The OS "increase contrast" setting (02-design-system.md § 9): Android's
 * high-contrast text, iOS's darker system colours.
 */
export function useMoreContrast(): boolean {
  const [enabled, setEnabled] = useState(false);
  useEffect(() => {
    let active = true;
    const read = () =>
      Platform.OS === 'ios'
        ? AccessibilityInfo.isDarkerSystemColorsEnabled()
        : AccessibilityInfo.isHighTextContrastEnabled();
    const eventName = Platform.OS === 'ios' ? 'darkerSystemColorsChanged' : 'highTextContrastChanged';
    read().then(
      (value) => active && setEnabled(value),
      () => undefined,
    );
    const subscription = AccessibilityInfo.addEventListener(eventName, (value: boolean) => setEnabled(value));
    return () => {
      active = false;
      subscription.remove();
    };
  }, []);
  return enabled;
}

/** Colour roles for the OS scheme and contrast setting; fonts once loaded. */
export function UiThemeProvider({ fontsLoaded, children }: { fontsLoaded: boolean; children: ReactNode }) {
  const scheme: UiTheme['scheme'] = useColorScheme() === 'dark' ? 'dark' : 'light';
  const moreContrast = useMoreContrast();
  const value = useMemo(
    () => ({ scheme, colors: colorsFor(scheme, moreContrast), fontsLoaded }),
    [scheme, moreContrast, fontsLoaded],
  );
  return <UiThemeContext.Provider value={value}>{children}</UiThemeContext.Provider>;
}

export function useUiTheme(): UiTheme {
  return useContext(UiThemeContext);
}

export function useColors(): ThemeColors {
  return useContext(UiThemeContext).colors;
}

const SYSTEM_WEIGHT: Record<FontWeight, TextStyle['fontWeight']> = {
  regular: '400',
  semibold: '600',
  bold: '700',
};

/**
 * Weight is a font family in React Native (02 § 2): a `fontWeight` on a custom
 * family falls back to synthetic bold on Android. If the family failed to
 * load, the system font carries the weight instead.
 */
export function fontStyle(weight: FontWeight, fontsLoaded: boolean): TextStyle {
  return fontsLoaded ? { fontFamily: theme.fontFamily[weight] } : { fontWeight: SYSTEM_WEIGHT[weight] };
}
