import { theme, type TypeRole } from '@zdravka/tokens/native';
import type { ReactNode } from 'react';
import { Text, type TextProps } from 'react-native';
import { useColors } from './theme';

type Props = Omit<TextProps, 'style' | 'maxFontSizeMultiplier'> & {
  variant?: TypeRole;
  tone?: 'primary' | 'secondary';
  children: ReactNode;
};

/** Text in a type role from the design tokens, with the role's Dynamic Type cap. */
export function AppText({ variant = 'body', tone = 'primary', ...props }: Props) {
  const colors = useColors();
  const { fontSize, lineHeight, letterSpacing, maxFontSizeMultiplier } = theme.type[variant];
  return (
    <Text
      {...props}
      maxFontSizeMultiplier={maxFontSizeMultiplier}
      style={{
        fontSize,
        lineHeight,
        letterSpacing,
        color: tone === 'primary' ? colors.textPrimary : colors.textSecondary,
      }}
    />
  );
}
