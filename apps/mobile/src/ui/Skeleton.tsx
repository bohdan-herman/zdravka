import { theme } from '@zdravka/tokens/native';
import { View } from 'react-native';
import { useColors } from './theme';

/**
 * First-sync placeholder rows (03 § Skeleton): static `bg-control` blocks in
 * the shape of the final list, no shimmer. Hidden from screen readers; the
 * screen announces the loading state in words.
 */
export function SkeletonRows({ count }: { count: number }) {
  const colors = useColors();
  const block = (width: `${number}%`, height: number) => ({
    width,
    height,
    borderRadius: theme.radius.sm,
    backgroundColor: colors.bgControl,
  });
  return (
    <View accessibilityElementsHidden importantForAccessibility="no-hide-descendants">
      {Array.from({ length: count }, (_, index) => (
        <View
          key={index}
          style={{ height: theme.size.rowDouble, justifyContent: 'center', gap: theme.space[2] }}
        >
          <View style={block('55%', theme.space[4])} />
          <View style={block('35%', theme.space[3])} />
        </View>
      ))}
    </View>
  );
}
