import { theme } from '@zdravka/tokens/native';
import { createContext, useCallback, useContext, useEffect, useRef, useState, type ReactNode } from 'react';
import { AccessibilityInfo, Platform, View } from 'react-native';
import Animated, {
  FadeIn,
  FadeOut,
  ReduceMotion,
  SlideInDown,
  useReducedMotion,
} from 'react-native-reanimated';
import { useSafeAreaInsets } from 'react-native-safe-area-context';
import { AppText } from './AppText';
import { useColors } from './theme';

/** Info toasts stay 3 s (03 § Toast); undo toasts arrive with M3. */
export const INFO_TOAST_MS = 3_000;
/** Native tab bar height, so the toast sits above it. */
const TAB_BAR_CLEARANCE = 64;

type ToastContextValue = { show: (message: string) => void };
const ToastContext = createContext<ToastContextValue | null>(null);

export function useToast(): ToastContextValue {
  const value = useContext(ToastContext);
  if (!value) throw new Error('useToast outside ToastProvider');
  return value;
}

/** One toast at a time; a new one replaces the old. Announced politely, focus never moves. */
export function ToastProvider({ children }: { children: ReactNode }) {
  const colors = useColors();
  const insets = useSafeAreaInsets();
  const reducedMotion = useReducedMotion();
  const [toast, setToast] = useState<{ id: number; message: string } | null>(null);
  const timer = useRef<ReturnType<typeof setTimeout> | null>(null);

  const show = useCallback((message: string) => {
    if (timer.current) clearTimeout(timer.current);
    setToast({ id: Date.now(), message });
    // Android reads the polite live region; iOS has none, so it is queued as an announcement.
    if (Platform.OS === 'ios')
      AccessibilityInfo.announceForAccessibilityWithOptions(message, { queue: true });
    timer.current = setTimeout(() => setToast(null), INFO_TOAST_MS);
  }, []);
  useEffect(
    () => () => {
      if (timer.current) clearTimeout(timer.current);
    },
    [],
  );

  const entering = reducedMotion
    ? FadeIn.duration(theme.duration.fast).reduceMotion(ReduceMotion.Never)
    : SlideInDown.duration(theme.duration.base);
  return (
    <ToastContext.Provider value={{ show }}>
      {children}
      <View
        pointerEvents="none"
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
              justifyContent: 'center',
              borderRadius: theme.radius.md,
              paddingHorizontal: theme.space[4],
              backgroundColor: colors.bgInverse,
            }}
          >
            <AppText tone="inverse">{toast.message}</AppText>
          </Animated.View>
        ) : null}
      </View>
    </ToastContext.Provider>
  );
}
