import { theme } from '@zdravka/tokens/native';
import { Check } from 'lucide-react-native';
import { View } from 'react-native';
import Svg, { Circle } from 'react-native-svg';
import { AppText } from './AppText';
import { useColors } from './theme';

const SIZE = theme.size.ring;
const STROKE = theme.size.ringStroke;
const RADIUS = (SIZE - STROKE) / 2;
const CIRCUMFERENCE = 2 * Math.PI * RADIUS;
/** *1/3* must fit inside the fixed 44 ring at any text size (mi-M9). */
export const RING_LABEL_MAX_SCALE = 1.2;

/** 03 § Round header: ring 44, round caps, *1/3* inside; a check when complete. An image to screen readers. */
export function ProgressRing({ done, total }: { done: number; total: number }) {
  const colors = useColors();
  const complete = total > 0 && done >= total;
  const fraction = total === 0 ? 0 : Math.min(done / total, 1);
  return (
    <View
      accessible
      accessibilityRole="image"
      accessibilityLabel={`Podáno ${done} ze ${total}`}
      style={{ width: SIZE, height: SIZE, alignItems: 'center', justifyContent: 'center' }}
    >
      <Svg width={SIZE} height={SIZE} style={{ position: 'absolute', transform: [{ rotate: '-90deg' }] }}>
        <Circle
          cx={SIZE / 2}
          cy={SIZE / 2}
          r={RADIUS}
          stroke={colors.ringTrack}
          strokeWidth={STROKE}
          fill="none"
        />
        {fraction > 0 ? (
          <Circle
            cx={SIZE / 2}
            cy={SIZE / 2}
            r={RADIUS}
            stroke={colors.ringFill}
            strokeWidth={STROKE}
            strokeLinecap="round"
            fill="none"
            strokeDasharray={`${CIRCUMFERENCE} ${CIRCUMFERENCE}`}
            strokeDashoffset={CIRCUMFERENCE * (1 - fraction)}
          />
        ) : null}
      </Svg>
      {complete ? (
        <Check size={theme.size.iconMd} color={colors.ringFill} strokeWidth={theme.iconStroke} />
      ) : (
        <AppText variant="caption" weight="bold" tabular maxFontSizeMultiplier={RING_LABEL_MAX_SCALE}>
          {`${done}/${total}`}
        </AppText>
      )}
    </View>
  );
}
