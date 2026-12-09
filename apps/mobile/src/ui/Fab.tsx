import { theme } from '@zdravka/tokens/native';
import { Plus } from 'lucide-react-native';
import { Platform, Pressable, View } from 'react-native';
import { AppText } from './AppText';
import { useColors, useUiTheme } from './theme';

/** 16 above the tab bar, 21 from the trailing edge (03 § FAB). */
const FAB_BOTTOM = 16;
const FAB_TRAILING = 21;
const FAB_SIZE = 56;
const FAB_ICON = 26;

/**
 * *Zapsat* (03 § Floating action button): iOS a 56 round button, Android an
 * extended FAB that shrinks to the icon while the list scrolls down.
 */
export function Fab({
  label = 'Zapsat',
  onPress,
  collapsed = false,
  bottom = 0,
}: {
  label?: string;
  onPress: () => void;
  collapsed?: boolean;
  /** Extra space below, e.g. a tab bar the screen draws under. */
  bottom?: number;
}) {
  const colors = useColors();
  const { scheme } = useUiTheme();
  const extended = Platform.OS === 'android' && !collapsed;
  return (
    <View
      pointerEvents="box-none"
      style={{ position: 'absolute', right: FAB_TRAILING, bottom: bottom + FAB_BOTTOM }}
    >
      <Pressable
        accessibilityRole="button"
        accessibilityLabel={label}
        onPress={onPress}
        style={({ pressed }) => ({
          height: FAB_SIZE,
          minWidth: FAB_SIZE,
          paddingHorizontal: extended ? theme.space[5] : 0,
          borderRadius: Platform.OS === 'ios' ? theme.radius.full : theme.space[4],
          flexDirection: 'row',
          alignItems: 'center',
          justifyContent: 'center',
          gap: theme.space[2],
          backgroundColor: pressed ? colors.accentSolidHover : colors.accentSolid,
          boxShadow: theme.shadow[scheme].level2,
        })}
      >
        <Plus size={FAB_ICON} color={colors.textOnAccent} strokeWidth={theme.iconStroke} />
        {extended ? (
          <AppText weight="bold" tone="onAccent">
            {label}
          </AppText>
        ) : null}
      </Pressable>
    </View>
  );
}
