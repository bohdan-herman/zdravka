import { describe, expect, it, jest } from '@jest/globals';
import { fireEvent, render, screen } from '@testing-library/react-native';
import { useEffect } from 'react';
import { AccessibilityInfo } from 'react-native';
import { ToastProvider, useToast, type ToastAction } from './Toast';

jest.mock('react-native-reanimated', () => jest.requireActual('../test/reanimated'));
jest.mock('react-native-worklets', () => ({
  scheduleOnRN: (fn: (...args: unknown[]) => void, ...args: unknown[]) => fn(...args),
}));
jest.mock('react-native-safe-area-context', () => ({
  useSafeAreaInsets: () => ({ top: 0, right: 0, bottom: 0, left: 0 }),
}));

function Shows({ action }: { action: ToastAction }) {
  const toast = useToast();
  useEffect(() => toast.show('Označeno · Adéla Šťastná', action), [toast, action]);
  return null;
}

describe('Toast (03 § Toast)', () => {
  it('tells the undo action when it is touched and let go (design N-2)', async () => {
    jest.spyOn(AccessibilityInfo, 'isScreenReaderEnabled').mockResolvedValue(false);
    const onHold = jest.fn();
    const action: ToastAction = { label: 'Zpět', onPress: jest.fn(), onHold };
    await render(
      <ToastProvider>
        <Shows action={action} />
      </ToastProvider>,
    );
    const message = await screen.findByText('Označeno · Adéla Šťastná');
    await fireEvent(message, 'pressIn');
    expect(onHold).toHaveBeenLastCalledWith(true);
    await fireEvent(message, 'pressOut');
    expect(onHold).toHaveBeenLastCalledWith(false);
    expect(onHold).toHaveBeenCalledTimes(2);
  });
});
