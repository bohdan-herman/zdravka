import { theme } from '@zdravka/tokens/native';
import { router } from 'expo-router';
import { Clock } from 'lucide-react-native';
import { Alert, Pressable, StyleSheet, View } from 'react-native';
import { AppText } from '../../ui/AppText';
import { useColors } from '../../ui/theme';
import type { TimelineEntry } from './timeline';

/** One *Deník* row (A8). Long press → *Opravit záznam*, which appends a correction (US-11). */
export function TimelineRow({ entry, childId }: { entry: TimelineEntry; childId: string }) {
  const colors = useColors();
  const correct = () => {
    if (!entry.correctAs) return;
    router.push({
      pathname: entry.correctAs === 'tick' ? '/compose/tick' : '/compose/entry',
      params: { kind: entry.correctAs, childId, supersedesId: entry.id },
    });
  };
  const ask = () =>
    Alert.alert(entry.title, undefined, [
      { text: 'Opravit záznam', onPress: correct },
      { text: 'Zrušit', style: 'cancel' },
    ]);
  const corrected = entry.correctedAt !== null;
  return (
    <Pressable
      accessible
      accessibilityLabel={[
        entry.time,
        entry.title,
        corrected ? `opraveno v ${entry.correctedAt}` : null,
        ...entry.lines,
      ]
        .filter(Boolean)
        .join(', ')}
      accessibilityActions={entry.correctAs ? [{ name: 'longpress', label: 'Opravit záznam' }] : []}
      onAccessibilityAction={(event) => event.nativeEvent.actionName === 'longpress' && correct()}
      onLongPress={entry.correctAs ? ask : undefined}
      style={({ pressed }) => ({
        flexDirection: 'row',
        gap: theme.space[3],
        paddingVertical: theme.space[3],
        borderBottomWidth: StyleSheet.hairlineWidth,
        borderBottomColor: colors.borderSubtle,
        backgroundColor: pressed && entry.correctAs ? colors.bgControl : 'transparent',
      })}
    >
      <View style={{ width: theme.space[12] }}>
        <AppText tabular tone="secondary">
          {entry.time}
        </AppText>
      </View>
      <View style={{ flex: 1, gap: theme.space[1] }}>
        <View style={{ flexDirection: 'row', flexWrap: 'wrap', alignItems: 'center', gap: theme.space[2] }}>
          <AppText weight="semibold" tone={corrected ? 'secondary' : 'primary'} strikethrough={corrected}>
            {entry.title}
          </AppText>
          {corrected ? (
            <AppText variant="caption" weight="bold" tone="secondary">
              {`opraveno → oprava ${entry.correctedAt ?? ''}`}
            </AppText>
          ) : null}
        </View>
        {entry.lines.map((line, index) => (
          <View key={index} style={{ flexDirection: 'row', alignItems: 'center', gap: theme.space[1] }}>
            {entry.pending && index === entry.lines.length - 1 ? (
              <Clock size={theme.size.iconSm} color={colors.textTertiary} strokeWidth={theme.iconStroke} />
            ) : null}
            <AppText variant="footnote" tone="secondary">
              {line}
            </AppText>
          </View>
        ))}
      </View>
    </Pressable>
  );
}
