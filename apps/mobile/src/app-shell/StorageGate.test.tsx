import { describe, expect, it, jest } from '@jest/globals';
import { render, screen } from '@testing-library/react-native';
import { theme } from '@zdravka/tokens/native';
import { StorageGate } from './StorageGate';

jest.mock('react-native-safe-area-context', () => ({
  useSafeAreaInsets: () => ({ top: 59, right: 0, bottom: 34, left: 0 }),
}));

describe('StorageGate (A17)', () => {
  it('starts 96 below the safe area, scrolls and offers no action', async () => {
    await render(<StorageGate />);
    expect(screen.getByRole('header', { name: 'Data v telefonu nelze zašifrovat' })).toBeOnTheScreen();
    expect(screen.queryByRole('button')).not.toBeOnTheScreen();
    const scroll = screen.getByTestId('blocking-screen');
    expect(scroll.props.contentContainerStyle).toMatchObject({ paddingTop: 59 + theme.space[24] });
  });
});
