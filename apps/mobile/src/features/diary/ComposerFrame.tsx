import { theme } from '@zdravka/tokens/native';
import { useRef, useState, type ReactNode } from 'react';
import {
  KeyboardAvoidingView,
  Platform,
  Pressable,
  ScrollView,
  StyleSheet,
  View,
  type ViewInstance,
} from 'react-native';
import { useSafeAreaInsets } from 'react-native-safe-area-context';
import { AppText } from '../../ui/AppText';
import { Callout } from '../../ui/Callout';
import { useColors } from '../../ui/theme';
import { useKeyboardShown } from '../../ui/useKeyboardShown';

/** An error that keeps the form open: shown inline above the footer, never as a toast (MJ-11). */
export type FrameError = { title: string; text?: string };

type Props = {
  children: ReactNode;
  footer: ReactNode;
  error?: FrameError | null | undefined;
};

/**
 * The composer and editor body with a sticky footer for the consequence line
 * and *Uložit* (A4, A5, 05 § 2 Long form). The footer rides above the
 * keyboard (05 § 3): the whole frame is a KeyboardAvoidingView. iOS presents
 * sheets above the root toast layer, so a save error is an inline danger
 * callout above the footer instead of a toast.
 *
 * KeyboardAvoidingView compares its parent-relative frame with the keyboard's
 * window position, so inside a sheet or below an opaque header it falls
 * short by the frame's distance from the window top. That distance is
 * measured and passed as the offset; while the keyboard is up the footer
 * drops the home-indicator inset, which the keyboard covers (design N-4).
 */
export function ComposerFrame({ children, footer, error }: Props) {
  const colors = useColors();
  const insets = useSafeAreaInsets();
  const keyboardShown = useKeyboardShown();
  const root = useRef<ViewInstance>(null);
  const [windowTop, setWindowTop] = useState(0);
  const bottomInset = keyboardShown
    ? 0
    : Platform.OS === 'android'
      ? insets.bottom
      : Math.max(insets.bottom - theme.space[2], 0);
  return (
    <View
      ref={root}
      style={{ flex: 1 }}
      onLayout={() => root.current?.measureInWindow((_x, y) => setWindowTop(Math.max(y, 0)))}
    >
      <KeyboardAvoidingView
        testID="composer-frame"
        behavior={Platform.OS === 'ios' ? 'padding' : 'height'}
        keyboardVerticalOffset={Platform.OS === 'ios' ? windowTop : 0}
        style={{ flex: 1, backgroundColor: colors.bgCanvas }}
      >
        <ScrollView
          contentInsetAdjustmentBehavior="automatic"
          keyboardShouldPersistTaps="handled"
          contentContainerStyle={{ padding: theme.screenMargin, gap: theme.space[4] }}
        >
          {children}
        </ScrollView>
        <View
          testID="composer-footer"
          style={{
            gap: theme.space[2],
            paddingHorizontal: theme.screenMargin,
            paddingTop: theme.space[3],
            paddingBottom: theme.space[3] + bottomInset,
            borderTopWidth: StyleSheet.hairlineWidth,
            borderTopColor: colors.borderSubtle,
            backgroundColor: colors.bgRaised,
          }}
        >
          {error ? (
            <View accessibilityLiveRegion="assertive">
              <Callout variant="danger" title={error.title}>
                {error.text}
              </Callout>
            </View>
          ) : null}
          {footer}
        </View>
      </KeyboardAvoidingView>
    </View>
  );
}

/** The local write failed (SQLite full or broken); the form stays open with its input. */
export const SAVE_FAILED: FrameError = {
  title: 'Záznam se nepodařilo uložit',
  text: 'V telefonu není místo. Uvolněte místo a zkuste to znovu.',
};

/** *Zrušit* in the sheet header with the full 48 pt target (02 § 6, mi-M11). */
export function HeaderCancel({ onPress, label = 'Zrušit' }: { onPress: () => void; label?: string }) {
  return (
    <Pressable
      accessibilityRole="button"
      onPress={onPress}
      style={{ minHeight: theme.size.targetMin, minWidth: theme.size.targetMin, justifyContent: 'center' }}
    >
      <AppText tone="accent">{label}</AppText>
    </Pressable>
  );
}
