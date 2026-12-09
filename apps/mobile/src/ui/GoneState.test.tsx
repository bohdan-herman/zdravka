import { describe, expect, it, jest } from '@jest/globals';
import { fireEvent, render, screen } from '@testing-library/react-native';
import { router } from 'expo-router';
import { GoneState } from './GoneState';

jest.mock('expo-router', () => ({ router: { back: jest.fn() } }));
jest.mock('react-native-safe-area-context', () => ({
  useSafeAreaInsets: () => ({ top: 59, right: 0, bottom: 34, left: 0 }),
}));

// mi-M10: a sheet whose record is gone says why and offers a way out.
describe('GoneState', () => {
  it('explains and closes the sheet', async () => {
    await render(<GoneState title="Dítě už v táboře není." text="Někdo ho mezitím odebral." />);
    expect(screen.getByText('Dítě už v táboře není.')).toBeOnTheScreen();
    await fireEvent.press(screen.getByRole('button', { name: 'Zavřít' }));
    expect(router.back).toHaveBeenCalledTimes(1);
  });
});
