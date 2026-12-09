import type { BodyPoint } from '@zdravka/contracts';
import { BODY_PATH, BODY_VIEWBOX, regionLabel, type BodyView } from '@zdravka/domain';
import { theme } from '@zdravka/tokens/native';
import { useCallback, useEffect, useRef } from 'react';
import { View } from 'react-native';
import {
  GestureDetector,
  useExclusiveGestures,
  usePanGesture,
  useTapGesture,
} from 'react-native-gesture-handler';
import Animated, {
  useAnimatedStyle,
  useReducedMotion,
  useSharedValue,
  withSpring,
} from 'react-native-reanimated';
import Svg, { Circle, Path, Text as SvgText } from 'react-native-svg';
import { scheduleOnRN } from 'react-native-worklets';
import { AppText } from '../../ui/AppText';
import { haptic } from '../../ui/haptics';
import { useUiTheme } from '../../ui/theme';
import { BODY_ASPECT, bodySummary, DRAG_LIFT_PT, pointAt } from './body-map';

/** Long press before a pin drops (03 § Body map). */
const LONG_PRESS_MS = 350;
/** Pin and halo radii on the interactive map, numbered pins on small maps. */
const PIN_R = 9;
const HALO_R = 18;
const NUMBERED_PIN_R = 11;
/** Side marks at waist height, in viewBox units. */
const SIDE_MARK_Y = 200;
const SIDE_MARK_INSET = 6;
/** Below this movement (normalised) a drag does not re-render. */
const MOVE_EPSILON = 0.004;
/** The number inside a 22 pt pin; a graphic size, smaller than any text role. */
const PIN_NUMBER_SIZE = 11;

/**
 * SVG text takes the weight as a font family like any RN text (02 § 2,
 * mi-M5); the system font carries the weight only if the family failed to load.
 */
function svgFont(weight: 'regular' | 'bold', fontsLoaded: boolean) {
  return fontsLoaded
    ? { fontFamily: theme.fontFamily[weight] }
    : { fontWeight: weight === 'bold' ? ('bold' as const) : ('normal' as const) };
}

export type NumberedPin = { point: BodyPoint; number: number };

type Props = {
  view: BodyView;
  width: number;
  /** The pin being placed; drawn only on its own view. */
  point?: BodyPoint | null;
  /** Without it the map is read only. */
  onChange?: (point: BodyPoint) => void;
  /** Existing pins on small read-only maps (report, child card). */
  pins?: readonly NumberedPin[];
};

/**
 * 03 § Body map: one neutral figure, front or back. Long press 350 ms drops
 * a pin with `spring-pin` and a haptic; dragging moves it 40 pt above the
 * finger with region ticks; a tap moves an existing pin. Screen readers place
 * the pin through the region list next to the map.
 */
export function BodyMap({ view, width, point = null, onChange, pins = [] }: Props) {
  const { colors, fontsLoaded } = useUiTheme();
  const reducedMotion = useReducedMotion();
  const height = width * BODY_ASPECT;
  const scale = width / BODY_VIEWBOX.width;
  const drop = useSharedValue(1);
  const last = useRef<BodyPoint | null>(point);
  useEffect(() => {
    last.current = point;
  }, [point]);
  const editable = onChange !== undefined;
  const shown = point && point.view === view ? point : null;

  const commit = useCallback(
    (xPt: number, yPt: number, dropped: boolean) => {
      if (!onChange) return;
      const next = pointAt(view, xPt, yPt, width);
      const previous = last.current;
      if (
        !dropped &&
        previous?.view === next.view &&
        Math.abs(previous.x - next.x) < MOVE_EPSILON &&
        Math.abs(previous.y - next.y) < MOVE_EPSILON
      ) {
        return;
      }
      if (dropped) {
        haptic('pinDrop');
        if (!reducedMotion) {
          drop.set(0);
          drop.set(withSpring(1, theme.spring.pin));
        }
      } else if (previous?.region !== next.region) {
        haptic('pinRegion');
      }
      last.current = next;
      onChange(next);
    },
    [onChange, view, width, reducedMotion, drop],
  );

  const pan = usePanGesture({
    enabled: editable,
    activateAfterLongPress: LONG_PRESS_MS,
    onActivate: (event) => {
      'worklet';
      scheduleOnRN(commit, event.x, event.y, true);
    },
    onUpdate: (event) => {
      'worklet';
      scheduleOnRN(commit, event.x, event.y - DRAG_LIFT_PT, false);
    },
  });
  const tap = useTapGesture({
    enabled: editable && shown !== null,
    onActivate: (event) => {
      'worklet';
      scheduleOnRN(commit, event.x, event.y, false);
    },
  });
  const gesture = useExclusiveGestures(pan, tap);

  const pinStyle = useAnimatedStyle(() => ({
    transform: [{ translateY: -12 * (1 - drop.value) }, { scale: 0.6 + 0.4 * drop.value }],
  }));

  const markLeft = view === 'front' ? 'P' : 'L';
  const markRight = view === 'front' ? 'L' : 'P';
  const visiblePins = pins.filter((pin) => pin.point.view === view);
  const summary = bodySummary(shown ? [shown] : visiblePins.map((pin) => pin.point));

  const figure = (
    <View
      accessible
      accessibilityRole="image"
      accessibilityLabel={summary}
      style={{ width, height, alignSelf: 'center' }}
    >
      <Svg width={width} height={height} viewBox={`0 0 ${BODY_VIEWBOX.width} ${BODY_VIEWBOX.height}`}>
        <Path d={BODY_PATH} fill={colors.bodyFill} stroke={colors.bodyStroke} strokeWidth={1.5 / scale} />
        <SvgText
          x={SIDE_MARK_INSET}
          y={SIDE_MARK_Y}
          fill={colors.textSecondary}
          fontSize={theme.type.caption.fontSize / scale}
          {...svgFont('regular', fontsLoaded)}
        >
          {markLeft}
        </SvgText>
        <SvgText
          x={BODY_VIEWBOX.width - SIDE_MARK_INSET}
          y={SIDE_MARK_Y}
          fill={colors.textSecondary}
          fontSize={theme.type.caption.fontSize / scale}
          {...svgFont('regular', fontsLoaded)}
          textAnchor="end"
        >
          {markRight}
        </SvgText>
        {visiblePins.map((pin) => (
          <Circle
            key={`${pin.number}`}
            cx={pin.point.x * BODY_VIEWBOX.width}
            cy={pin.point.y * BODY_VIEWBOX.height}
            r={NUMBERED_PIN_R / scale}
            fill={colors.pin}
            stroke={colors.pinRing}
            strokeWidth={2 / scale}
          />
        ))}
        {visiblePins.map((pin) => (
          <SvgText
            key={`n${pin.number}`}
            x={pin.point.x * BODY_VIEWBOX.width}
            y={pin.point.y * BODY_VIEWBOX.height + 4 / scale}
            fill={colors.pinRing}
            fontSize={PIN_NUMBER_SIZE / scale}
            {...svgFont('bold', fontsLoaded)}
            textAnchor="middle"
          >
            {String(pin.number)}
          </SvgText>
        ))}
      </Svg>
      {shown ? (
        <Animated.View
          pointerEvents="none"
          style={[
            {
              position: 'absolute',
              left: shown.x * width - HALO_R,
              top: shown.y * height - HALO_R,
              width: HALO_R * 2,
              height: HALO_R * 2,
              borderRadius: HALO_R,
              alignItems: 'center',
              justifyContent: 'center',
              backgroundColor: colors.accentSubtle,
            },
            pinStyle,
          ]}
        >
          <View
            style={{
              width: PIN_R * 2,
              height: PIN_R * 2,
              borderRadius: PIN_R,
              backgroundColor: colors.pinSelected,
              borderWidth: theme.borderWidth.focus,
              borderColor: colors.pinRing,
            }}
          />
        </Animated.View>
      ) : null}
      {shown ? (
        <View
          pointerEvents="none"
          style={{
            position: 'absolute',
            top: Math.max(shown.y * height - HALO_R - theme.space[8], 0),
            left: 0,
            right: 0,
            alignItems: shown.x < 0.35 ? 'flex-start' : shown.x > 0.65 ? 'flex-end' : 'center',
          }}
        >
          <View
            style={{
              backgroundColor: colors.bgInverse,
              borderRadius: theme.radius.sm,
              paddingHorizontal: theme.space[2],
              paddingVertical: theme.space[1],
            }}
          >
            <AppText variant="footnote" weight="semibold" tone="inverse">
              {regionLabel(shown.region)}
            </AppText>
          </View>
        </View>
      ) : null}
    </View>
  );

  return editable ? <GestureDetector gesture={gesture}>{figure}</GestureDetector> : figure;
}
