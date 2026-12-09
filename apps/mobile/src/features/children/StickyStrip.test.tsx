import { describe, expect, it, jest } from '@jest/globals';
import { render, screen } from '@testing-library/react-native';
import type { ChildDto, PlanDto } from '@zdravka/contracts';
import { StyleSheet } from 'react-native';
import { StickyStrip } from './ChildCardScreen';

jest.mock('expo-router/react-navigation', () => ({ useHeaderHeight: () => 116 }));
jest.mock('expo-router', () => ({ router: { push: jest.fn() }, Stack: { Screen: () => null } }));
jest.mock('@shopify/flash-list', () => ({ FlashList: () => null }));
jest.mock('react-native-reanimated', () => jest.requireActual('../../test/reanimated'));
jest.mock('react-native-worklets', () => ({ scheduleOnRN: jest.fn() }));
jest.mock('react-native-gesture-handler', () => ({
  GestureDetector: ({ children }: { children: React.ReactNode }) => children,
  usePanGesture: () => ({}),
  useTapGesture: () => ({}),
}));
jest.mock('./ChildBody', () => ({ ChildBody: () => null, useBodyPins: () => [] }));
jest.mock('../documents/ChildDocuments', () => ({ ChildDocuments: () => null }));
jest.mock('../documents/useChildDocuments', () => ({ useChildDocuments: () => ({ documents: [] }) }));
jest.mock('./useTimeline', () => ({ useTimeline: () => ({}) }));
jest.mock('./queries', () => ({ useChild: () => ({}) }));
jest.mock('../../sync/SyncPill', () => ({ SyncPill: () => null }));

const child = {
  id: 'c1',
  firstName: 'Adéla',
  lastName: 'Šťastná',
  allergies: 'arašídy a všechny ořechy, anafylaxe — při kontaktu ihned EpiPen a volat 155',
  guardianName: 'Lenka Šťastná',
  guardianPhone: null,
} as ChildDto;
const plans = [
  { drugName: 'Zyrtec', asNeeded: false, scheduleTimes: ['19:30'] },
  { drugName: 'EpiPen', asNeeded: true, scheduleTimes: [] },
] as unknown as PlanDto[];

describe('StickyStrip (A8)', () => {
  it('sits below the translucent iOS header (design N-5)', async () => {
    await render(<StickyStrip child={child} plans={plans} />);
    const style = StyleSheet.flatten(screen.getByTestId('sticky-strip').props.style) as { top: number };
    expect(style.top).toBe(116);
  });

  it('never cuts the allergy; only the medicines line is truncated (design N-10)', async () => {
    await render(<StickyStrip child={child} plans={plans} />);
    expect(screen.getByText(child.allergies ?? '').props.numberOfLines).toBeUndefined();
    const medicines = screen.getByTestId('sticky-strip-medicines');
    expect(medicines.props.numberOfLines).toBe(1);
    expect(screen.getByText('Zyrtec 19:30 · EpiPen při potřebě')).toBeOnTheScreen();
  });
});
