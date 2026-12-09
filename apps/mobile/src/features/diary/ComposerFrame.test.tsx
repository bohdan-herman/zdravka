import { describe, expect, it, jest } from '@jest/globals';
import { fireEvent, render, screen, within } from '@testing-library/react-native';
import { StyleSheet, Text } from 'react-native';
import { ComposerFrame, HeaderCancel, SAVE_FAILED } from './ComposerFrame';

jest.mock('react-native-safe-area-context', () => ({
  useSafeAreaInsets: () => ({ top: 59, right: 0, bottom: 34, left: 0 }),
}));

describe('ComposerFrame', () => {
  it('keeps the footer inside the keyboard-avoiding frame (MJ-8)', async () => {
    await render(
      <ComposerFrame footer={<Text>Uložit</Text>}>
        <Text>Co se stalo</Text>
      </ComposerFrame>,
    );
    const frame = screen.getByTestId('composer-frame');
    expect(within(frame).getByTestId('composer-footer')).toBeOnTheScreen();
    expect(within(screen.getByTestId('composer-footer')).getByText('Uložit')).toBeOnTheScreen();
  });

  it('shows a save error inline above the footer, not as a toast (MJ-11)', async () => {
    await render(
      <ComposerFrame error={SAVE_FAILED} footer={<Text>Uložit</Text>}>
        <Text>Co se stalo</Text>
      </ComposerFrame>,
    );
    const footer = within(screen.getByTestId('composer-footer'));
    expect(footer.getByText('Záznam se nepodařilo uložit')).toBeOnTheScreen();
    expect(footer.getByText(/Uvolněte místo/)).toBeOnTheScreen();
  });

  it('gives Zrušit the full 48 pt target (mi-M11)', async () => {
    const onPress = jest.fn();
    await render(<HeaderCancel onPress={onPress} />);
    const button = screen.getByRole('button', { name: 'Zrušit' });
    const style = StyleSheet.flatten(button.props.style) as { minHeight: number; minWidth: number };
    expect(style.minHeight).toBeGreaterThanOrEqual(48);
    expect(style.minWidth).toBeGreaterThanOrEqual(48);
    await fireEvent.press(button);
    expect(onPress).toHaveBeenCalledTimes(1);
  });
});
