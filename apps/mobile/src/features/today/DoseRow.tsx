import type { SlotState } from '@zdravka/domain';
import { theme } from '@zdravka/tokens/native';
import { Check, ChevronRight, Clock3, Copy, Hand, TriangleAlert, UserX } from 'lucide-react-native';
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
import { haptic, type HapticEvent } from '../../ui/haptics';
import { useColors, useUiTheme } from '../../ui/theme';
import { panelSide, swipeOutcome, swipeZone, zoneHaptic, type SwipeOutcome, type SwipeZone } from './swipe';

export type DoseRowProps = {
  childName: string;
  allergies: string | null;
  medicine: string;
  doseLine: string;
  state: SlotState;
  pending: boolean;
  /** The round is over and this slot was never recorded (*nezapsáno*). */
  past: boolean;
  /** For "not here": when the re-reminder rings (*znovu v 8:41*). */
  againAt: string | null;
  /** The outcome's time and who recorded it (*07:32 · Tereza*). */
  outcomeLine: string | null;
  /** The device's re-reminder interval, named on the *Není tu* panel. */
  againMinutes: number;
  onRecord: (outcome: SwipeOutcome) => void;
  onOpen: () => void;
  onResolve: () => void;
};

const OUTCOME_LABEL = {
  given: 'Podáno',
  refused: 'Odmítnuto',
  absent: 'Není tu',
  skipped: 'Nepodáno',
} as const;
const SPRING = theme.spring.snap;

/** One meaning per pattern (05 § 4). */
export const DOSE_HAPTIC: Record<SwipeOutcome, HapticEvent> = {
  given: 'doseGiven',
  refused: 'doseRefused',
  absent: 'doseAbsent',
};

function onZoneChange(from: SwipeZone, to: SwipeZone) {
  const event = zoneHaptic(from, to);
  if (event) haptic(event);
}

function StatusCircle({ state }: { state: SlotState }) {
  const colors = useColors();
  const size = theme.size.statusCircle;
  const fill = {
    open: null,
    given: colors.doseGiven,
    refused: colors.doseRefused,
    skipped: colors.doseOpen,
    absent: null,
  }[state.status];
  return (
    <View
      testID="status-circle"
      style={{
        width: size,
        height: size,
        borderRadius: size / 2,
        borderWidth: fill ? 0 : theme.borderWidth.focus,
        borderStyle: state.status === 'absent' ? 'dashed' : 'solid',
        borderColor: state.possibleDoubleDose
          ? colors.doseDouble
          : state.status === 'absent'
            ? colors.doseAbsent
            : colors.doseOpen,
        backgroundColor: state.possibleDoubleDose ? colors.doseDouble : (fill ?? 'transparent'),
        alignItems: 'center',
        justifyContent: 'center',
      }}
    >
      {state.status === 'given' && !state.possibleDoubleDose ? (
        <Check size={theme.size.iconSm} color={colors.textOnAccent} strokeWidth={theme.iconStroke + 1} />
      ) : null}
      {state.possibleDoubleDose ? (
        <Copy size={theme.size.iconSm} color={colors.textOnDanger} strokeWidth={theme.iconStroke} />
      ) : null}
      {/* The amber and blue states carry a glyph: their contrast exception relies on it (02 § 1, mi-M1). */}
      {state.status === 'refused' && !state.possibleDoubleDose ? (
        <View testID="glyph-refused">
          <Hand size={theme.size.iconSm} color={colors.textOnWarning} strokeWidth={theme.iconStroke} />
        </View>
      ) : null}
      {state.status === 'absent' && !state.possibleDoubleDose ? (
        <View testID="glyph-absent">
          <UserX size={theme.size.iconSm} color={colors.doseAbsent} strokeWidth={theme.iconStroke} />
        </View>
      ) : null}
    </View>
  );
}

type PanelProps = {
  offset: SharedValue<number>;
  width: SharedValue<number>;
  againMinutes: number;
  reducedMotion: boolean;
};

/**
 * The coloured panels under the face. With reduced motion the face stays put,
 * so they are drawn over it instead and appear only while a zone is armed
 * (03 § Dose row *Reduced motion*, MJ-4). Decorative: the row's actions say it.
 */
function Panels({ offset, width, againMinutes, reducedMotion }: PanelProps) {
  const colors = useColors();
  const leading = useAnimatedStyle(() => ({
    opacity: panelSide(offset.value, width.value, reducedMotion) === 'leading' ? 1 : 0,
  }));
  const trailing = useAnimatedStyle(() => ({
    opacity: panelSide(offset.value, width.value, reducedMotion) === 'trailing' ? 1 : 0,
    backgroundColor: swipeZone(offset.value, width.value) === -2 ? colors.infoSolid : colors.warningSolid,
  }));
  const refusedLabel = useAnimatedStyle(() => ({
    opacity: swipeZone(offset.value, width.value) === -2 ? 0 : 1,
  }));
  const absentLabel = useAnimatedStyle(() => ({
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
          Podáno
        </AppText>
      </Animated.View>
      <Animated.View style={[panel, { justifyContent: 'flex-end' }, trailing]}>
        <Animated.View
          style={[{ flexDirection: 'row', alignItems: 'center', gap: theme.space[2] }, refusedLabel]}
        >
          <AppText weight="bold" tone="onWarning">
            Odmítnuto
          </AppText>
          <Hand size={theme.size.iconLg} color={colors.textOnWarning} strokeWidth={theme.iconStroke} />
        </Animated.View>
        <Animated.View
          style={[
            {
              position: 'absolute',
              right: theme.screenMargin,
              flexDirection: 'row',
              alignItems: 'center',
              gap: theme.space[2],
            },
            absentLabel,
          ]}
        >
          <AppText weight="bold" tone="onInfo">
            {`Není tu · připomenu za ${againMinutes} min`}
          </AppText>
          <UserX size={theme.size.iconLg} color={colors.textOnInfo} strokeWidth={theme.iconStroke} />
        </Animated.View>
      </Animated.View>
    </View>
  );
}

/**
 * The signature dose row (03 § Dose row): swipe right *Podáno*, left
 * *Odmítnuto*, long left *Není tu*; tap opens the dose sheet, which is the
 * single-pointer path (WCAG 2.5.7). Screen readers get the same actions.
 * The row never leaves the list: the face springs back and the circle fills.
 */
export function DoseRow(props: DoseRowProps) {
  const { scheme, colors } = useUiTheme();
  const reducedMotion = useReducedMotion();
  const width = useSharedValue(0);
  const offset = useSharedValue(0);
  const armed = useSharedValue<SwipeZone>(0);
  const { onRecord } = props;

  const commit = useCallback(
    (outcome: SwipeOutcome) => {
      haptic(DOSE_HAPTIC[outcome]);
      onRecord(outcome);
    },
    [onRecord],
  );

  const pan = usePanGesture({
    // 10 pt sideways before the row claims the gesture; vertical movement scrolls the list.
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

  const face = useAnimatedStyle(() => ({
    transform: [{ translateX: reducedMotion ? 0 : offset.value }],
    boxShadow: offset.value === 0 ? 'none' : theme.shadow[scheme].level1,
  }));

  const { state } = props;
  const statusText = state.possibleDoubleDose
    ? 'možná dvojitá dávka'
    : state.status === 'open'
      ? props.past
        ? 'nezapsáno'
        : 'nepodáno'
      : OUTCOME_LABEL[state.status].toLowerCase();
  const label = [
    props.childName,
    props.allergies ? `alergie ${props.allergies}` : null,
    `${props.medicine} ${props.doseLine}`,
    statusText,
    props.outcomeLine,
    props.againAt ? `znovu v ${props.againAt}` : null,
    props.pending ? 'čeká na odeslání' : null,
  ]
    .filter(Boolean)
    .join(', ');

  const actions = [
    { name: 'given', label: 'Podáno' },
    { name: 'refused', label: 'Odmítnuto' },
    { name: 'absent', label: 'Není tu' },
    { name: 'activate', label: 'Otevřít detail' },
    ...(state.possibleDoubleDose ? [{ name: 'resolve', label: 'Vyřešit' }] : []),
  ];

  return (
    <View
      onLayout={(event: LayoutChangeEvent) => {
        width.value = event.nativeEvent.layout.width;
      }}
      style={{ overflow: 'hidden' }}
    >
      {reducedMotion ? null : (
        <Panels offset={offset} width={width} againMinutes={props.againMinutes} reducedMotion={false} />
      )}
      <GestureDetector gesture={pan}>
        <Animated.View style={face}>
          <Pressable
            accessible
            accessibilityRole="button"
            accessibilityLabel={label}
            accessibilityActions={actions}
            onAccessibilityAction={(event) => {
              const action = event.nativeEvent.actionName;
              if (action === 'given' || action === 'refused' || action === 'absent') commit(action);
              else if (action === 'resolve') props.onResolve();
              else props.onOpen();
            }}
            onPress={state.possibleDoubleDose ? props.onResolve : props.onOpen}
            style={({ pressed }) => ({
              minHeight: theme.size.rowDouble,
              flexDirection: 'row',
              alignItems: 'center',
              gap: theme.space[3],
              paddingHorizontal: theme.screenMargin,
              paddingVertical: theme.space[2],
              borderBottomWidth: StyleSheet.hairlineWidth,
              borderBottomColor: colors.borderSubtle,
              backgroundColor: state.possibleDoubleDose
                ? colors.dangerSubtle
                : pressed
                  ? colors.bgControl
                  : colors.bgCanvas,
            })}
          >
            <StatusCircle state={state} />
            <View style={{ flex: 1 }}>
              <View style={{ flexDirection: 'row', alignItems: 'center', gap: theme.space[2] }}>
                <View style={{ flexShrink: 1 }}>
                  <AppText weight="semibold" numberOfLines={1}>
                    {props.childName}
                  </AppText>
                </View>
                {props.allergies ? (
                  <View style={{ flexDirection: 'row', alignItems: 'center', gap: theme.space[1] }}>
                    <TriangleAlert
                      size={theme.size.iconSm}
                      color={colors.dangerText}
                      strokeWidth={theme.iconStroke}
                    />
                    <AppText variant="footnote" tone="danger" weight="semibold">
                      alergie
                    </AppText>
                  </View>
                ) : null}
              </View>
              <AppText variant="footnote" tone="secondary">
                <AppText variant="footnote" weight="semibold">
                  {props.medicine}
                </AppText>
                {` · ${props.doseLine}`}
              </AppText>
              {props.againAt && state.status === 'absent' ? (
                <AppText variant="footnote" tone="info" weight="semibold">
                  {`znovu v ${props.againAt}`}
                </AppText>
              ) : null}
            </View>
            <View style={{ alignItems: 'flex-end' }}>
              {state.possibleDoubleDose ? (
                <AppText variant="footnote" tone="danger" weight="bold">
                  Vyřešit
                </AppText>
              ) : state.status === 'open' ? (
                props.past ? (
                  <AppText variant="footnote" tone="warning" weight="semibold">
                    nezapsáno
                  </AppText>
                ) : (
                  <ChevronRight
                    size={theme.size.iconMd}
                    color={colors.textTertiary}
                    strokeWidth={theme.iconStroke}
                  />
                )
              ) : state.status === 'absent' ? null : (
                <AppText variant="footnote" weight="semibold">
                  {OUTCOME_LABEL[state.status]}
                </AppText>
              )}
              {props.outcomeLine ? (
                <View style={{ flexDirection: 'row', alignItems: 'center', gap: theme.space[1] }}>
                  {props.pending ? (
                    <Clock3
                      size={theme.size.iconSm}
                      color={colors.textTertiary}
                      strokeWidth={theme.iconStroke}
                    />
                  ) : null}
                  <AppText variant="footnote" tone="secondary" tabular>
                    {props.outcomeLine}
                  </AppText>
                </View>
              ) : null}
            </View>
          </Pressable>
        </Animated.View>
      </GestureDetector>
      {reducedMotion ? (
        <Panels offset={offset} width={width} againMinutes={props.againMinutes} reducedMotion />
      ) : null}
    </View>
  );
}
