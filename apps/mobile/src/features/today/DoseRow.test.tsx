import { describe, expect, it, jest } from '@jest/globals';
import { fireEvent, render, screen } from '@testing-library/react-native';
import { StyleSheet } from 'react-native';
import * as Haptics from 'expo-haptics';
import type { SlotState } from '@zdravka/domain';
import { DoseRow, type DoseRowProps } from './DoseRow';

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

const open: SlotState = {
  status: 'open',
  latest: null,
  possibleDoubleDose: false,
  givenEvents: [],
  history: [],
};

async function renderRow(overrides: Partial<DoseRowProps> = {}) {
  const props: DoseRowProps = {
    childName: 'Matyáš Procházka',
    allergies: null,
    medicine: 'Euthyrox',
    doseLine: '50 µg, nalačno',
    state: open,
    pending: false,
    past: false,
    againAt: null,
    outcomeLine: null,
    againMinutes: 60,
    onRecord: jest.fn(),
    onOpen: jest.fn(),
    onResolve: jest.fn(),
    ...overrides,
  };
  await render(<DoseRow {...props} />);
  return props;
}

describe('DoseRow (03 § Dose row)', () => {
  it('is one element with the child, medicine and status', async () => {
    await renderRow();
    expect(screen.getByLabelText('Matyáš Procházka, Euthyrox 50 µg, nalačno, nepodáno')).toBeOnTheScreen();
  });

  it('offers every swipe as an accessibility action', async () => {
    const props = await renderRow();
    const row = screen.getByRole('button');
    await fireEvent(row, 'accessibilityAction', { nativeEvent: { actionName: 'given' } });
    await fireEvent(row, 'accessibilityAction', { nativeEvent: { actionName: 'absent' } });
    await fireEvent(row, 'accessibilityAction', { nativeEvent: { actionName: 'activate' } });
    expect(props.onRecord).toHaveBeenNthCalledWith(1, 'given');
    expect(props.onRecord).toHaveBeenNthCalledWith(2, 'absent');
    expect(props.onOpen).toHaveBeenCalledTimes(1);
  });

  it('plays one haptic per outcome (05 § 4, design MJ-5)', async () => {
    await renderRow();
    const row = screen.getByRole('button');
    await fireEvent(row, 'accessibilityAction', { nativeEvent: { actionName: 'given' } });
    expect(Haptics.notificationAsync).toHaveBeenLastCalledWith(Haptics.NotificationFeedbackType.Success);
    await fireEvent(row, 'accessibilityAction', { nativeEvent: { actionName: 'refused' } });
    expect(Haptics.notificationAsync).toHaveBeenLastCalledWith(Haptics.NotificationFeedbackType.Warning);
    await fireEvent(row, 'accessibilityAction', { nativeEvent: { actionName: 'absent' } });
    expect(Haptics.impactAsync).toHaveBeenLastCalledWith(Haptics.ImpactFeedbackStyle.Soft);
  });

  it('marks queued and past rows and sends a possible double dose to resolve', async () => {
    const latest = {
      id: 'a',
      status: 'given' as const,
      recordedAt: '2026-07-15T17:34:00.000Z',
      recordedByName: 'Tereza',
      deviceId: 'p',
    };
    const props = await renderRow({
      state: { status: 'given', latest, possibleDoubleDose: true, givenEvents: [latest], history: [latest] },
      pending: true,
      outcomeLine: '19:34 · Tereza',
    });
    expect(screen.getByLabelText(/možná dvojitá dávka, 19:34 · Tereza, čeká na odeslání/)).toBeOnTheScreen();
    await fireEvent.press(screen.getByRole('button'));
    expect(props.onResolve).toHaveBeenCalledTimes(1);
  });

  it('marks refused and not-here circles with a glyph, not colour alone (design mi-M1)', async () => {
    const latest = {
      id: 'a',
      recordedAt: '2026-07-15T05:34:00.000Z',
      recordedByName: 'Tereza',
      deviceId: 'p',
    };
    const refused = { ...latest, status: 'refused' as const };
    await renderRow({ state: { ...open, status: 'refused', latest: refused, history: [refused] } });
    expect(screen.getByTestId('glyph-refused')).toBeOnTheScreen();
    const absent = { ...latest, status: 'absent' as const };
    await renderRow({ state: { ...open, status: 'absent', latest: absent, history: [absent] } });
    expect(screen.getByTestId('glyph-absent')).toBeOnTheScreen();
  });

  it('sizes the status circle from the statusCircle token (design mi-M6)', async () => {
    await renderRow();
    const style = StyleSheet.flatten(screen.getByTestId('status-circle').props.style) as {
      width: number;
      height: number;
      borderRadius: number;
    };
    expect(style).toMatchObject({ width: 28, height: 28, borderRadius: 14 });
  });

  it('says nezapsáno for an open dose of a past round', async () => {
    await renderRow({ past: true });
    expect(screen.getByText('nezapsáno')).toBeOnTheScreen();
  });
});
