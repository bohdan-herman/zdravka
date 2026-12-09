import { theme } from '@zdravka/tokens/native';
import {
  createContext,
  useCallback,
  useContext,
  useEffect,
  useMemo,
  useRef,
  useState,
  type ReactNode,
} from 'react';
import { AccessibilityInfo, Platform, Pressable, View } from 'react-native';
import Animated, {
  Easing,
  FadeIn,
  FadeOut,
  ReduceMotion,
  SlideInDown,
  useAnimatedStyle,
  useReducedMotion,
  useSharedValue,
  withTiming,
  cancelAnimation,
} from 'react-native-reanimated';
import { useSafeAreaInsets } from 'react-native-safe-area-context';
import { AppText } from './AppText';
import { useColors } from './theme';

/** Info toasts stay 3 s, undo toasts 5 s (03 § Toast). */
export const INFO_TOAST_MS = 3_000;
export const UNDO_TOAST_MS = theme.duration.undo;
/** A screen reader needs longer to reach the undo action. */
const SCREEN_READER_FACTOR = 3;
/** Native tab bar height, so the toast sits above it. */
const TAB_BAR_CLEARANCE = 64;
const TIMER_BAR_HEIGHT = 3;

/**
 * `onHold` hears when the toast is touched (true) and let go (false), so work
 * waiting on the toast pauses with it (design N-2).
 */
export type ToastAction = { label: string; onPress: () => void; onHold?: (held: boolean) => void };
type ToastContextValue = { show: (message: string, action?: ToastAction) => void };
type Toast = { id: number; message: string; action: ToastAction | null; durationMs: number };

const ToastContext = createContext<ToastContextValue | null>(null);

export function useToast(): ToastContextValue {
  const value = useContext(ToastContext);
  if (!value) throw new Error('useToast outside ToastProvider');
  return value;
}

/**
 * One toast at a time; a new one replaces the old (03 § Toast). Undo toasts
 * show a 3 px timer bar and pause while touched. Announced politely; focus
 * never moves.
 */
export function ToastProvider({ children }: { children: ReactNode }) {
  const colors = useColors();
  const insets = useSafeAreaInsets();
  const reducedMotion = useReducedMotion();
  const [toast, setToast] = useState<Toast | null>(null);
  const timer = useRef<ReturnType<typeof setTimeout> | null>(null);
  const deadline = useRef(0);
  const remaining = useRef(0);
  const progress = useSharedValue(1);
  /** The action whose toast is touched right now; released if the toast goes away first. */
  const held = useRef<ToastAction | null>(null);
  const release = useCallback(() => {
    held.current?.onHold?.(false);
    held.current = null;
  }, []);

  const startTimer = useCallback(
    (ms: number) => {
      if (timer.current) clearTimeout(timer.current);
      deadline.current = Date.now() + ms;
      timer.current = setTimeout(() => {
        release();
        setToast(null);
      }, ms);
      progress.set(withTiming(0, { duration: ms, easing: Easing.linear }));
    },
    [progress, release],
  );

  const show = useCallback(
    (message: string, action?: ToastAction) => {
      void AccessibilityInfo.isScreenReaderEnabled().then((screenReader) => {
        const base = action ? UNDO_TOAST_MS : INFO_TOAST_MS;
        const durationMs = action && screenReader ? base * SCREEN_READER_FACTOR : base;
        release();
        progress.set(1);
        setToast({ id: Date.now(), message, action: action ?? null, durationMs });
        startTimer(durationMs);
        // Android reads the polite live region; iOS has none, so it is queued as an announcement.
        if (Platform.OS === 'ios') {
          AccessibilityInfo.announceForAccessibilityWithOptions(
            action ? `${message}. ${action.label}` : message,
            { queue: true },
          );
        }
      });
    },
    [progress, release, startTimer],
  );

  useEffect(
    () => () => {
      if (timer.current) clearTimeout(timer.current);
      release();
    },
    [release],
  );

  const pause = () => {
    if (timer.current) clearTimeout(timer.current);
    remaining.current = Math.max(deadline.current - Date.now(), 0);
    cancelAnimation(progress);
    if (toast?.action && held.current !== toast.action) {
      held.current = toast.action;
      toast.action.onHold?.(true);
    }
  };
  const resume = () => {
    release();
    startTimer(remaining.current);
  };

  const barStyle = useAnimatedStyle(() => ({ width: `${progress.value * 100}%` }));
  const entering = reducedMotion
    ? FadeIn.duration(theme.duration.fast).reduceMotion(ReduceMotion.Never)
    : SlideInDown.duration(theme.duration.base);
  const value = useMemo(() => ({ show }), [show]);

  return (
    <ToastContext.Provider value={value}>
      {children}
      <View
        pointerEvents="box-none"
        style={{
          position: 'absolute',
          left: theme.space[3],
          right: theme.space[3],
          bottom: insets.bottom + TAB_BAR_CLEARANCE + theme.space[3],
        }}
      >
        {toast ? (
          <Animated.View
            key={toast.id}
            entering={entering}
            exiting={FadeOut.duration(theme.duration.fast).reduceMotion(ReduceMotion.Never)}
            accessibilityLiveRegion="polite"
            style={{
              minHeight: theme.size.targetPrimary,
              borderRadius: theme.radius.md,
              overflow: 'hidden',
              backgroundColor: colors.bgInverse,
            }}
          >
            <Pressable
              onPressIn={toast.action ? pause : undefined}
              onPressOut={toast.action ? resume : undefined}
              style={{
                minHeight: theme.size.targetPrimary,
                flexDirection: 'row',
                alignItems: 'center',
                gap: theme.space[3],
                paddingLeft: theme.space[4],
              }}
            >
              <View style={{ flex: 1, paddingVertical: theme.space[3] }}>
                <AppText tone="inverse">{toast.message}</AppText>
              </View>
              {toast.action ? (
                <Pressable
                  accessibilityRole="button"
                  accessibilityLabel={toast.action.label}
                  onPress={() => {
                    release();
                    toast.action?.onPress();
                    if (timer.current) clearTimeout(timer.current);
                    setToast(null);
                  }}
                  style={{
                    minHeight: theme.size.targetPrimary,
                    minWidth: theme.size.targetPrimary,
                    paddingHorizontal: theme.space[4],
                    justifyContent: 'center',
                  }}
                >
                  <AppText weight="bold" tone="toastAction">
                    {toast.action.label}
                  </AppText>
                </Pressable>
              ) : null}
            </Pressable>
            {toast.action ? (
              <Animated.View
                style={[{ height: TIMER_BAR_HEIGHT, backgroundColor: colors.toastAction }, barStyle]}
              />
            ) : null}
          </Animated.View>
        ) : null}
      </View>
    </ToastContext.Provider>
  );
}
