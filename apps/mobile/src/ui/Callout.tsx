import { theme } from '@zdravka/tokens/native';
import { CircleAlert, Info, TriangleAlert } from 'lucide-react-native';
import type { ReactNode } from 'react';
import { View } from 'react-native';
import { AppText } from './AppText';
import { useColors } from './theme';

type Props = {
  variant: 'info' | 'warning' | 'danger';
  title: string;
  children?: ReactNode;
  action?: ReactNode;
};

/** Callout per 03-components.md: filled block, icon 20, title body 700, text footnote. */
export function Callout({ variant, title, children, action }: Props) {
  const colors = useColors();
  const palette = {
    info: { bg: colors.infoSubtle, border: colors.infoBorder, fg: colors.infoText, Icon: Info },
    warning: {
      bg: colors.warningSubtle,
      border: colors.warningBorder,
      fg: colors.warningText,
      Icon: TriangleAlert,
    },
    danger: {
      bg: colors.dangerSubtle,
      border: colors.dangerBorder,
      fg: colors.dangerText,
      Icon: CircleAlert,
    },
  }[variant];
  return (
    <View
      accessible={!action}
      style={{
        backgroundColor: palette.bg,
        borderColor: palette.border,
        borderWidth: variant === 'danger' ? theme.borderWidth.container : 0,
        borderRadius: theme.radius.md,
        paddingVertical: theme.space[3],
        paddingHorizontal: theme.space[4],
        gap: theme.space[2],
      }}
    >
      <View style={{ flexDirection: 'row', gap: theme.space[2], alignItems: 'flex-start' }}>
        <palette.Icon size={theme.size.iconMd} color={palette.fg} strokeWidth={theme.iconStroke} />
        <View style={{ flex: 1, gap: theme.space[1] }}>
          <AppText weight="bold" tone={variant}>
            {title}
          </AppText>
          {typeof children === 'string' ? (
            <AppText variant="footnote" tone={variant}>
              {children}
            </AppText>
          ) : (
            children
          )}
        </View>
      </View>
      {action}
    </View>
  );
}
