import { describe, expect, it, jest } from '@jest/globals';
import { fireEvent, render, screen } from '@testing-library/react-native';
import * as Haptics from 'expo-haptics';
import { StyleSheet } from 'react-native';
import type { InboxItem } from './inbox';
import { InboxRow } from './InboxRow';

jest.mock('react-native-reanimated', () => jest.requireActual('../../test/reanimated'));
jest.mock('react-native-gesture-handler', () => ({
  GestureDetector: ({ children }: { children: React.ReactNode }) => children,
  usePanGesture: () => ({}),
}));
jest.mock('react-native-worklets', () => ({
  scheduleOnRN: (fn: (...args: unknown[]) => void, ...args: unknown[]) => fn(...args),
}));
jest.mock('expo-haptics', () => ({
  selectionAsync: jest.fn(() => Promise.resolve()),
  impactAsync: jest.fn(() => Promise.resolve()),
  notificationAsync: jest.fn(() => Promise.resolve()),
  performAndroidHapticsAsync: jest.fn(() => Promise.resolve()),
  ImpactFeedbackStyle: { Light: 'light', Medium: 'medium', Soft: 'soft' },
  NotificationFeedbackType: { Success: 'success', Warning: 'warning', Error: 'error' },
  AndroidHaptics: {},
}));

const item: InboxItem = {
  id: 's1',
  childId: 'c1',
  childName: 'Adéla Šťastná',
  groupName: 'Lišky',
  kind: 'declaration',
  submittedAt: '2026-07-12T05:38:00Z',
  state: 'unread',
  declaration: { check: 'valid', date: '2026-07-12', signer: 'Lenka Šťastná' },
  replacesAt: null,
};

describe('InboxRow (03 § Inbox row)', () => {
  it('reads as one element and offers the swipes as actions', async () => {
    const onReview = jest.fn();
    const onOpen = jest.fn();
    await render(<InboxRow item={item} timeZone="Europe/Prague" onReview={onReview} onOpen={onOpen} />);
    const row = screen.getByRole('button');
    expect(row.props.accessibilityLabel).toMatch(
      /^nepřečteno, Adéla Šťastná, Prohlášení o bezinfekčnosti, Lišky, 7:38, ✓ Platné/,
    );
    await fireEvent(row, 'accessibilityAction', { nativeEvent: { actionName: 'accepted' } });
    await fireEvent(row, 'accessibilityAction', { nativeEvent: { actionName: 'flagged' } });
    await fireEvent.press(row);
    expect(onReview).toHaveBeenNthCalledWith(1, 'accepted');
    expect(onReview).toHaveBeenNthCalledWith(2, 'flagged');
    expect(onOpen).toHaveBeenCalledTimes(1);
  });

  it('sizes the unread dot from the unreadDot token (design mi-M6)', async () => {
    await render(<InboxRow item={item} timeZone="Europe/Prague" onReview={jest.fn()} onOpen={jest.fn()} />);
    const style = StyleSheet.flatten(screen.getByTestId('unread-dot').props.style) as {
      width: number;
      height: number;
      borderRadius: number;
    };
    expect(style).toMatchObject({ width: 10, height: 10, borderRadius: 5 });
  });

  it('gives accept, flag and no changes their own haptic (05 § 4, design MJ-5)', async () => {
    await render(<InboxRow item={item} timeZone="Europe/Prague" onReview={jest.fn()} onOpen={jest.fn()} />);
    const row = screen.getByRole('button');
    await fireEvent(row, 'accessibilityAction', { nativeEvent: { actionName: 'accepted' } });
    expect(Haptics.notificationAsync).toHaveBeenLastCalledWith(Haptics.NotificationFeedbackType.Success);
    await fireEvent(row, 'accessibilityAction', { nativeEvent: { actionName: 'flagged' } });
    expect(Haptics.impactAsync).toHaveBeenLastCalledWith(Haptics.ImpactFeedbackStyle.Light);
    await fireEvent(row, 'accessibilityAction', { nativeEvent: { actionName: 'dismissed' } });
    expect(Haptics.impactAsync).toHaveBeenLastCalledWith(Haptics.ImpactFeedbackStyle.Soft);
  });
});
