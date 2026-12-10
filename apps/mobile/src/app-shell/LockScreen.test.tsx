import { describe, expect, it, jest } from '@jest/globals';
import { fireEvent, render, screen } from '@testing-library/react-native';
import { LockScreen } from './LockScreen';

jest.mock('react-native-safe-area-context', () => ({
  useSafeAreaInsets: () => ({ top: 59, right: 0, bottom: 34, left: 0 }),
}));

describe('LockScreen (A16)', () => {
  it('unlocks on request and says when verification failed', async () => {
    const onUnlock = jest.fn();
    await render(<LockScreen failed onUnlock={onUnlock} />);
    expect(screen.getByText('Zdravka je zamčená')).toBeOnTheScreen();
    expect(screen.getByText(/Nepodařilo se ověřit/)).toBeOnTheScreen();
    await fireEvent.press(screen.getByRole('button', { name: 'Odemknout' }));
    expect(onUnlock).toHaveBeenCalledTimes(1);
  });
});
