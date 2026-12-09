import type { ReviewOutcome } from '@zdravka/contracts';
import { theme } from '@zdravka/tokens/native';
import { Check, Flag, Minus } from 'lucide-react-native';
import { useCallback } from 'react';
import { Pressable, StyleSheet, View, type LayoutChangeEvent } from 'react-native';
import { GestureDetector, usePanGesture } from 'react-native-gesture-handler';
import Animated, {
  useAnimatedStyle,
  useReducedMotion,
  useSharedValue,
  withSpring,
  type SharedValue,
} from 'react-native-reanimated';
import { scheduleOnRN } from 'react-native-worklets';
import { AppText } from '../../ui/AppText';
import { formatClock } from '../../ui/format';
import { haptic, type HapticEvent } from '../../ui/haptics';
import { useColors } from '../../ui/theme';
import {
  panelSide,
  swipeOutcome,
  swipeZone,
  zoneHaptic,
  type SwipeOutcome,
  type SwipeZone,
} from '../today/swipe';
import { KIND_LABEL, type InboxItem } from './inbox';
import { itemLabel, itemSummary } from './inbox-format';

const SPRING = theme.spring.snap;

/**
 * The dose row's thresholds, inbox meanings (03 § Inbox row): right =
 * *Převzít*, left = *Označit*, full left = *Bez změn*.
 */
const OUTCOME: Record<SwipeOutcome, ReviewOutcome> = {
  given: 'accepted',
  refused: 'flagged',
  absent: 'dismissed',
};

/** 05 § 4: accept / flag / no changes each have their own pattern. */
export const REVIEW_HAPTIC: Record<ReviewOutcome, HapticEvent> = {
  accepted: 'inboxAccept',
  flagged: 'inboxFlag',
  dismissed: 'inboxNoChanges',
};

function onZoneChange(from: SwipeZone, to: SwipeZone) {
  const event = zoneHaptic(from, to);
  if (event) haptic(event);
}

type Props = {
  item: InboxItem;
  timeZone: string;
  onReview: (outcome: ReviewOutcome) => void;
  onOpen: () => void;
};

export function InboxRow({ item, timeZone, onReview, onOpen }: Props) {
  const colors = useColors();
  const reducedMotion = useReducedMotion();
  const width = useSharedValue(0);
  const offset = useSharedValue(0);
  const armed = useSharedValue<SwipeZone>(0);

  const review = useCallback(
    (outcome: ReviewOutcome) => {
      haptic(REVIEW_HAPTIC[outcome]);
      onReview(outcome);
    },
    [onReview],
  );
  const commit = useCallback((outcome: SwipeOutcome) => review(OUTCOME[outcome]), [review]);

  const pan = usePanGesture({
    activeOffsetX: [-10, 10],
    failOffsetY: [-10, 10],
    onUpdate: (event) => {
      'worklet';
      offset.value = event.translationX;
      const zone = swipeZone(event.translationX, width.value);
      if (zone !== armed.value) {
        scheduleOnRN(onZoneChange, armed.value, zone);
        armed.value = zone;
      }
    },
    onDeactivate: (event) => {
      'worklet';
      const outcome = swipeOutcome(event.translationX, event.velocityX, width.value);
      if (armed.value !== 0 && !outcome) scheduleOnRN(onZoneChange, armed.value, 0);
      armed.value = 0;
      offset.value = reducedMotion ? 0 : withSpring(0, SPRING);
      if (outcome) scheduleOnRN(commit, outcome);
    },
  });
  const face = useAnimatedStyle(() => ({ transform: [{ translateX: reducedMotion ? 0 : offset.value }] }));
  const kind = KIND_LABEL[item.kind];
  const unread = item.state === 'unread';
  const summary = itemSummary(item, timeZone);

  return (
    <View
      onLayout={(event: LayoutChangeEvent) => {
        width.value = event.nativeEvent.layout.width;
      }}
      style={{ overflow: 'hidden' }}
    >
      {reducedMotion ? null : <Panels offset={offset} width={width} reducedMotion={false} />}
      <GestureDetector gesture={pan}>
        <Animated.View style={face}>
          <Pressable
            accessible
            accessibilityRole="button"
            accessibilityLabel={itemLabel(item, kind, timeZone)}
            accessibilityActions={[
              { name: 'accepted', label: 'Převzít' },
              { name: 'dismissed', label: 'Bez změn' },
              { name: 'flagged', label: 'Označit' },
              { name: 'activate', label: 'Otevřít' },
            ]}
            onAccessibilityAction={(event) => {
              const action = event.nativeEvent.actionName;
              if (action === 'accepted' || action === 'dismissed' || action === 'flagged') review(action);
              else onOpen();
            }}
            onPress={onOpen}
            style={({ pressed }) => ({
              minHeight: theme.size.rowDouble,
              flexDirection: 'row',
              gap: theme.space[3],
              paddingHorizontal: theme.screenMargin,
              paddingVertical: theme.space[3],
              borderBottomWidth: StyleSheet.hairlineWidth,
              borderBottomColor: colors.borderSubtle,
              backgroundColor: pressed ? colors.bgControl : colors.bgCanvas,
            })}
          >
            <View style={{ width: theme.size.unreadDot, paddingTop: theme.space[2] }}>
              {unread ? (
                <View
                  testID="unread-dot"
                  style={{
                    width: theme.size.unreadDot,
                    height: theme.size.unreadDot,
                    borderRadius: theme.size.unreadDot / 2,
                    backgroundColor: colors.accentSolid,
                  }}
                />
              ) : null}
            </View>
            <View style={{ flex: 1, gap: theme.space[1] }}>
              <View style={{ flexDirection: 'row', justifyContent: 'space-between', gap: theme.space[2] }}>
                <View style={{ flexShrink: 1 }}>
                  <AppText weight={unread ? 'bold' : 'semibold'} numberOfLines={1}>
                    {item.childName}
                  </AppText>
                </View>
                <AppText variant="footnote" tone="secondary" tabular>
                  {formatClock(item.submittedAt, timeZone)}
                </AppText>
              </View>
              <AppText variant="footnote" tone="secondary">
                {item.groupName ? `${kind} · ${item.groupName}` : kind}
              </AppText>
              {summary ? (
                <AppText
                  variant="footnote"
                  tone={item.declaration && item.declaration.check !== 'valid' ? 'warning' : 'secondary'}
                  numberOfLines={2}
                >
                  {summary}
                </AppText>
              ) : null}
            </View>
          </Pressable>
        </Animated.View>
      </GestureDetector>
      {reducedMotion ? <Panels offset={offset} width={width} reducedMotion /> : null}
    </View>
  );
}

/** Under the face; over it with reduced motion, shown only while armed (MJ-4). */
function Panels({
  offset,
  width,
  reducedMotion,
}: {
  offset: SharedValue<number>;
  width: SharedValue<number>;
  reducedMotion: boolean;
}) {
  const colors = useColors();
  const leading = useAnimatedStyle(() => ({
    opacity: panelSide(offset.value, width.value, reducedMotion) === 'leading' ? 1 : 0,
  }));
  const trailing = useAnimatedStyle(() => ({
    opacity: panelSide(offset.value, width.value, reducedMotion) === 'trailing' ? 1 : 0,
    backgroundColor: swipeZone(offset.value, width.value) === -2 ? colors.bgInverse : colors.warningSolid,
  }));
  const flagLabel = useAnimatedStyle(() => ({
    opacity: swipeZone(offset.value, width.value) === -2 ? 0 : 1,
  }));
  const dismissLabel = useAnimatedStyle(() => ({
    opacity: swipeZone(offset.value, width.value) === -2 ? 1 : 0,
  }));
  const panel = {
    position: 'absolute' as const,
    top: 0,
    right: 0,
    bottom: 0,
    left: 0,
    flexDirection: 'row' as const,
    alignItems: 'center' as const,
    paddingHorizontal: theme.screenMargin,
    gap: theme.space[2],
  };
  const trailingLabel = {
    position: 'absolute' as const,
    right: theme.screenMargin,
    flexDirection: 'row' as const,
    alignItems: 'center' as const,
    gap: theme.space[2],
  };
  return (
    <View
      pointerEvents="none"
      accessibilityElementsHidden
      importantForAccessibility="no-hide-descendants"
      style={StyleSheet.absoluteFill}
    >
      <Animated.View style={[panel, { backgroundColor: colors.successSolid }, leading]}>
        <Check size={theme.size.iconLg} color={colors.textOnAccent} strokeWidth={theme.iconStroke} />
        <AppText weight="bold" tone="onAccent">
          Převzít
        </AppText>
      </Animated.View>
      <Animated.View style={[panel, { justifyContent: 'flex-end' }, trailing]}>
        <Animated.View style={[trailingLabel, flagLabel]}>
          <AppText weight="bold" tone="onWarning">
            Označit
          </AppText>
          <Flag size={theme.size.iconLg} color={colors.textOnWarning} strokeWidth={theme.iconStroke} />
        </Animated.View>
        <Animated.View style={[trailingLabel, dismissLabel]}>
          <AppText weight="bold" tone="inverse">
            Bez změn
          </AppText>
          <Minus size={theme.size.iconLg} color={colors.textInverse} strokeWidth={theme.iconStroke} />
        </Animated.View>
      </Animated.View>
    </View>
  );
}
