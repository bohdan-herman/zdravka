import { describe, expect, it } from '@jest/globals';
import { colorsFor, theme } from '@zdravka/tokens/native';
import { DefaultTheme } from 'expo-router';
import { navigationTheme, searchBarColors } from './navigation-theme';

describe('navigationTheme', () => {
  it.each(['light', 'dark'] as const)('maps the %s colour roles onto the navigation theme', (scheme) => {
    const colors = colorsFor(scheme);
    expect(navigationTheme(scheme, colors, false)).toEqual({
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
    });
  });

  it('gives the dark header a dark background, so light status-bar icons stay readable', () => {
    expect(navigationTheme('dark', colorsFor('dark'), false).colors.card).toBe(colorsFor('dark').bgCanvas);
    expect(navigationTheme('dark', colorsFor('dark'), false).colors.card).not.toBe(DefaultTheme.colors.card);
  });

  it('uses the more-contrast colours it is given', () => {
    const colors = colorsFor('light', true);
    expect(navigationTheme('light', colors, false).colors.text).toBe(colors.textPrimary);
  });

  it('switches header fonts to Atkinson Hyperlegible Next once loaded', () => {
    expect(navigationTheme('light', colorsFor('light'), true).fonts.bold).toEqual({
      fontFamily: theme.fontFamily.bold,
      fontWeight: 'normal',
    });
  });
});

describe('searchBarColors', () => {
  it.each(['light', 'dark'] as const)(
    'colours the %s search bar icons and text from the tokens',
    (scheme) => {
      const colors = colorsFor(scheme);
      expect(searchBarColors(colors)).toEqual({
        headerIconColor: colors.textPrimary,
        textColor: colors.textPrimary,
        hintTextColor: colors.textSecondary,
        tintColor: colors.accentText,
      });
    },
  );

  it('keeps the search icon light on the dark header', () => {
    const dark = colorsFor('dark');
    expect(searchBarColors(dark).headerIconColor).toBe(dark.textPrimary);
    expect(searchBarColors(dark).headerIconColor).not.toBe(navigationTheme('dark', dark, false).colors.card);
  });
});
