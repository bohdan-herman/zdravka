import { describe, expect, it } from '@jest/globals';
import { colorsFor } from '@zdravka/tokens/native';
import { DefaultTheme } from 'expo-router';
import { navigationTheme } from './navigation-theme';

describe('navigationTheme', () => {
  it.each(['light', 'dark'] as const)('maps the %s colour roles onto the navigation theme', (scheme) => {
    const colors = colorsFor(scheme);
    expect(navigationTheme(scheme)).toEqual({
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
    expect(navigationTheme('dark').colors.card).toBe(colorsFor('dark').bgCanvas);
    expect(navigationTheme('dark').colors.card).not.toBe(DefaultTheme.colors.card);
  });
});
