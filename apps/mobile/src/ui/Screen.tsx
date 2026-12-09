import { theme } from '@zdravka/tokens/native';
import type { ReactNode } from 'react';
import { Platform, ScrollView, type ScrollViewProps } from 'react-native';
import { useSafeAreaInsets } from 'react-native-safe-area-context';
import { useColors } from './theme';

type Props = Omit<ScrollViewProps, 'contentContainerStyle' | 'style'> & {
  children: ReactNode;
  testID?: string;
};

/**
 * The scrolling screen body under a native header (02 § 9): iOS insets the
 * content below the translucent header and above the home indicator itself
 * (`automatic`); Android draws edge to edge, so the bottom inset is added
 * there only — adding it on iOS too doubled the bottom space (M0 review).
 */
export function Screen({ children, ...props }: Props) {
  const colors = useColors();
  const insets = useSafeAreaInsets();
  return (
    <ScrollView
      {...props}
      contentInsetAdjustmentBehavior="automatic"
      automaticallyAdjustKeyboardInsets
      keyboardShouldPersistTaps="handled"
      style={{ backgroundColor: colors.bgCanvas }}
      contentContainerStyle={{
        padding: theme.screenMargin,
        paddingBottom: theme.screenMargin + (Platform.OS === 'android' ? insets.bottom : 0),
        gap: theme.space[4],
      }}
    >
      {children}
    </ScrollView>
  );
}
