import { describe, expect, it, jest } from '@jest/globals';
import { render, screen } from '@testing-library/react-native';
import { theme } from '@zdravka/tokens/native';
import { StyleSheet } from 'react-native';
import { BoardSummary } from './BoardSummary';

jest.mock('react-native-reanimated', () => jest.requireActual('../../test/reanimated'));
jest.mock('react-native-worklets', () => ({
  scheduleOnRN: (fn: (...args: unknown[]) => void, ...args: unknown[]) => fn(...args),
}));

describe('BoardSummary (04 § A11)', () => {
  it('draws the bar with spacing tokens only (design mi-M6)', async () => {
    await render(<BoardSummary counts={{ missing: 2, too_early: 1, valid: 5 }} onPress={jest.fn()} />);
    const style = StyleSheet.flatten(
      screen.getByTestId('board-bar', { includeHiddenElements: true }).props.style,
    ) as {
      height: number;
      borderRadius: number;
      gap: number;
    };
    expect(style).toMatchObject({
      height: theme.space[2],
      borderRadius: theme.space[1],
      gap: theme.space[1] / 2,
    });
  });
});
