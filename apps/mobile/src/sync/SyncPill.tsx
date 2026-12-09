import { theme } from '@zdravka/tokens/native';
import { router } from 'expo-router';
import {
  CloudCheck,
  CloudOff,
  CloudUpload,
  History,
  KeyRound,
  RefreshCw,
  TriangleAlert,
} from 'lucide-react-native';
import { Pressable } from 'react-native';
import { AppText } from '../ui/AppText';
import { useColors } from '../ui/theme';
import { useSync } from './SyncProvider';

const ICONS = {
  problem: TriangleAlert,
  'session-ended': KeyRound,
  offline: CloudOff,
  sending: CloudUpload,
  syncing: RefreshCw,
  stale: History,
  synced: CloudCheck,
} as const;

/** Header trailing item (03 § Sync pill); opens the *Synchronizace* sheet. */
export function SyncPill() {
  const colors = useColors();
  const { pill } = useSync();
  const Icon = ICONS[pill.kind];
  const warning = pill.kind === 'problem' || pill.kind === 'session-ended' || pill.kind === 'stale';
  return (
    <Pressable
      accessibilityRole="button"
      accessibilityLabel={pill.label}
      accessibilityHint="Otevře stav synchronizace"
      accessibilityLiveRegion={pill.kind === 'problem' || pill.kind === 'session-ended' ? 'polite' : 'none'}
      hitSlop={theme.space[2]}
      onPress={() => router.push('/sync')}
      style={({ pressed }) => ({
        height: theme.space[8],
        borderRadius: theme.radius.full,
        paddingHorizontal: theme.space[3],
        flexDirection: 'row',
        alignItems: 'center',
        gap: theme.space[1],
        backgroundColor: warning
          ? colors.warningSubtle
          : pressed
            ? colors.bgControlPressed
            : colors.bgControl,
      })}
    >
      <Icon
        size={theme.size.iconSm}
        strokeWidth={theme.iconStroke}
        color={
          pill.kind === 'synced' ? colors.successText : warning ? colors.warningText : colors.textSecondary
        }
      />
      <AppText variant="footnote" weight="semibold" tone={warning ? 'warning' : 'primary'}>
        {pill.label}
      </AppText>
    </Pressable>
  );
}
