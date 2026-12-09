import type { DeclarationStatus } from '@zdravka/domain';
import { theme } from '@zdravka/tokens/native';
import { ChevronRight } from 'lucide-react-native';
import { Pressable, View } from 'react-native';
import { AppText } from '../../ui/AppText';
import { czPlural } from '../../ui/format';
import { useColors } from '../../ui/theme';

export type BoardCounts = Record<DeclarationStatus, number>;

export function boardCounts(board: readonly { status: DeclarationStatus }[]): BoardCounts {
  const counts: BoardCounts = { missing: 0, too_early: 0, valid: 0 };
  for (const row of board) counts[row.status] += 1;
  return counts;
}

/** *3 chybí · 1 příliš brzy · 42 platných z 46*, with Czech plurals (mi-M14). */
export function boardLine(counts: BoardCounts): string {
  const total = counts.missing + counts.too_early + counts.valid;
  return `${counts.missing} chybí · ${counts.too_early} příliš brzy · ${czPlural(counts.valid, 'platné', 'platná', 'platných')} z ${total}`;
}

/** A11 § 1: the departure board in one card — a stacked bar, missing first. */
export function BoardSummary({ counts, onPress }: { counts: BoardCounts; onPress: () => void }) {
  const colors = useColors();
  const line = boardLine(counts);
  const segments = [
    { key: 'missing', count: counts.missing, color: colors.dangerSolid },
    { key: 'too_early', count: counts.too_early, color: colors.warningSolid },
    { key: 'valid', count: counts.valid, color: colors.successSolid },
  ].filter((segment) => segment.count > 0);
  return (
    <Pressable
      accessibilityRole="button"
      accessibilityLabel={`Tabule odjezdu, ${line}`}
      onPress={onPress}
      style={({ pressed }) => ({
        margin: theme.screenMargin,
        padding: theme.space[4],
        gap: theme.space[2],
        borderRadius: theme.radius.md,
        borderWidth: theme.borderWidth.container,
        borderColor: colors.borderSubtle,
        backgroundColor: pressed ? colors.bgControl : colors.bgRaised,
      })}
    >
      <View style={{ flexDirection: 'row', justifyContent: 'space-between', alignItems: 'center' }}>
        <AppText weight="semibold">Tabule odjezdu</AppText>
        <ChevronRight size={theme.size.iconMd} color={colors.textTertiary} strokeWidth={theme.iconStroke} />
      </View>
      <View
        testID="board-bar"
        style={{
          flexDirection: 'row',
          height: theme.space[2],
          borderRadius: theme.space[2] / 2,
          overflow: 'hidden',
          // Half a space step: a hairline seam between the segments.
          gap: theme.space[1] / 2,
        }}
        importantForAccessibility="no-hide-descendants"
      >
        {segments.map((segment) => (
          <View key={segment.key} style={{ flex: segment.count, backgroundColor: segment.color }} />
        ))}
      </View>
      <AppText variant="footnote" tone="secondary" tabular>
        {line}
      </AppText>
    </Pressable>
  );
}
