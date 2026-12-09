import { theme } from '@zdravka/tokens/native';
import { ChevronRight } from 'lucide-react-native';
import type { ReactNode } from 'react';
import { Platform, Pressable, StyleSheet, View } from 'react-native';
import { AppText, type TextTone } from './AppText';
import { useColors } from './theme';

type Props = {
  title: string;
  meta?: string;
  leading?: ReactNode;
  trailing?: ReactNode;
  onPress?: () => void;
  tone?: TextTone;
  accessibilityLabel?: string;
  accessibilityHint?: string;
};

/** Generic row (03-components.md): 56 / 72 high, hairline divider, one accessibility element. */
export function ListRow({
  title,
  meta,
  leading,
  trailing,
  onPress,
  tone = 'primary',
  accessibilityLabel,
  accessibilityHint,
}: Props) {
  const colors = useColors();
  const content = (
    <>
      {leading ? <View style={{ width: theme.size.iconLg, alignItems: 'center' }}>{leading}</View> : null}
      <View style={{ flex: 1 }}>
        <AppText weight="semibold" tone={tone}>
          {title}
        </AppText>
        {meta ? (
          <AppText variant="footnote" tone="secondary">
            {meta}
          </AppText>
        ) : null}
      </View>
      {trailing}
      {onPress && Platform.OS === 'ios' && !trailing ? (
        <ChevronRight size={theme.size.iconMd} color={colors.textTertiary} strokeWidth={theme.iconStroke} />
      ) : null}
    </>
  );
  const style = {
    minHeight: meta ? theme.size.rowDouble : theme.size.rowSingle,
    flexDirection: 'row' as const,
    alignItems: 'center' as const,
    gap: theme.space[3],
    paddingVertical: theme.space[2],
    borderBottomWidth: StyleSheet.hairlineWidth,
    borderBottomColor: colors.borderSubtle,
  };
  const label = accessibilityLabel ?? (meta ? `${title}, ${meta}` : title);
  if (!onPress) {
    return (
      <View accessible accessibilityLabel={label} style={style}>
        {content}
      </View>
    );
  }
  return (
    <Pressable
      accessibilityRole="button"
      accessibilityLabel={label}
      accessibilityHint={accessibilityHint}
      onPress={onPress}
      style={({ pressed }) => ({ ...style, backgroundColor: pressed ? colors.bgControl : 'transparent' })}
    >
      {content}
    </Pressable>
  );
}
