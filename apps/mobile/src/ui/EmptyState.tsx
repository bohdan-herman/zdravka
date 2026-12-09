import { theme } from '@zdravka/tokens/native';
import type { LucideIcon } from 'lucide-react-native';
import type { ReactNode } from 'react';
import { View } from 'react-native';
import { AppText } from './AppText';
import { useColors } from './theme';

type Props = { icon: LucideIcon; title: string; text: string; action?: ReactNode };

/**
 * 03 § Empty state: left-aligned, 96 below the header, one teaching sentence
 * and one action. Title and text stay separate elements, so the title keeps
 * its heading role (a grouped `accessible` view would drop it, mi-M24).
 */
export function EmptyState({ icon: Icon, title, text, action }: Props) {
  const colors = useColors();
  return (
    <View style={{ paddingTop: theme.space[24], gap: theme.space[3], alignItems: 'flex-start' }}>
      <Icon size={theme.space[8]} color={colors.accentText} strokeWidth={theme.iconStroke} />
      <View style={{ gap: theme.space[1] }}>
        <AppText variant="title3" weight="bold" accessibilityRole="header">
          {title}
        </AppText>
        <AppText tone="secondary">{text}</AppText>
      </View>
      {action}
    </View>
  );
}
