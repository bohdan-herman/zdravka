import { describe, expect, it } from '@jest/globals';
import { render, screen } from '@testing-library/react-native';
import { ProgressRing, RING_LABEL_MAX_SCALE } from './ProgressRing';

describe('ProgressRing (03 § Round header)', () => {
  it('caps the count inside the fixed ring so it cannot overflow at 200 % (design mi-M9)', async () => {
    await render(<ProgressRing done={1} total={3} />);
    expect(screen.getByText('1/3').props.maxFontSizeMultiplier).toBe(RING_LABEL_MAX_SCALE);
    expect(screen.getByLabelText('Podáno 1 ze 3')).toBeOnTheScreen();
  });
});
