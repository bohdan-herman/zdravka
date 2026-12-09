import { theme } from '@zdravka/tokens/native';
import { router } from 'expo-router';
import {
  Bandage,
  Bug,
  ChevronRight,
  MessageCircle,
  NotebookPen,
  Pill,
  Thermometer,
} from 'lucide-react-native';
import { Pressable, StyleSheet, View } from 'react-native';
import { AppText } from '../../ui/AppText';
import { Screen } from '../../ui/Screen';
import { useColors } from '../../ui/theme';
import { COMPOSER_KINDS, type ComposerKind } from './entry-form';

const ICONS: Record<ComposerKind, typeof Bandage> = {
  injury: Bandage,
  illness: Thermometer,
  tick: Bug,
  prn_medication: Pill,
  observation: NotebookPen,
  parent_contact: MessageCircle,
};

/** Where a kind's form lives: ticks have their own body-map screen (A5). */
export function composerPath(kind: ComposerKind): '/compose/tick' | '/compose/entry' {
  return kind === 'tick' ? '/compose/tick' : '/compose/entry';
}

/** A4 step 1: what to record, as six large rows. The child comes next unless preset. */
export function KindChooser({ childId }: { childId: string | undefined }) {
  const colors = useColors();
  return (
    <Screen>
      <View style={{ gap: theme.space[1] }}>
        {COMPOSER_KINDS.map(({ kind, label }) => {
          const Icon = ICONS[kind];
          return (
            <Pressable
              key={kind}
              accessibilityRole="button"
              accessibilityLabel={label}
              onPress={() =>
                childId
                  ? router.push({ pathname: composerPath(kind), params: { kind, childId } })
                  : router.push({ pathname: '/compose/child', params: { kind } })
              }
              style={({ pressed }) => ({
                minHeight: theme.size.rowDouble,
                flexDirection: 'row',
                alignItems: 'center',
                gap: theme.space[4],
                borderBottomWidth: StyleSheet.hairlineWidth,
                borderBottomColor: colors.borderSubtle,
                backgroundColor: pressed ? colors.bgControl : 'transparent',
              })}
            >
              <Icon size={theme.size.iconLg} color={colors.accentText} strokeWidth={theme.iconStroke} />
              <View style={{ flex: 1 }}>
                <AppText variant="title3" weight="semibold">
                  {label}
                </AppText>
              </View>
              <ChevronRight
                size={theme.size.iconMd}
                color={colors.textTertiary}
                strokeWidth={theme.iconStroke}
              />
            </Pressable>
          );
        })}
      </View>
    </Screen>
  );
}
