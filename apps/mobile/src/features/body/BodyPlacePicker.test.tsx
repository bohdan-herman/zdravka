import { describe, expect, it, jest } from '@jest/globals';
import { fireEvent, render, screen } from '@testing-library/react-native';
import { BodyPlacePicker } from './BodyPlacePicker';

jest.mock('react-native-reanimated', () => jest.requireActual('react-native-reanimated/mock'));
jest.mock('react-native-gesture-handler', () => ({
  GestureDetector: ({ children }: { children: React.ReactNode }) => children,
  usePanGesture: () => ({}),
  useTapGesture: () => ({}),
  useExclusiveGestures: () => ({}),
}));
jest.mock('react-native-worklets', () => ({
  scheduleOnRN: (fn: (...args: unknown[]) => void, ...args: unknown[]) => fn(...args),
}));
jest.mock('expo-haptics', () => ({
  selectionAsync: jest.fn(),
  impactAsync: jest.fn(),
  ImpactFeedbackStyle: { Medium: 'medium' },
}));

describe('BodyPlacePicker (M4.2, 03 § Body map)', () => {
  it('places the pin from the region list, the screen-reader path', async () => {
    const onChange = jest.fn();
    await render(<BodyPlacePicker point={null} onChange={onChange} />);
    expect(screen.getByLabelText('Postava, bez označeného místa')).toBeOnTheScreen();
    await fireEvent.press(screen.getByText('Vybrat ze seznamu'));
    await fireEvent.changeText(screen.getByLabelText('Hledat místo'), 'leve kol');
    await fireEvent.press(screen.getByText('levé koleno'));
    expect(onChange).toHaveBeenCalledWith(expect.objectContaining({ view: 'front', region: 'knee_l' }));
  });

  it('names the placed region and marks a pin on the other view', async () => {
    await render(
      <BodyPlacePicker
        point={{ view: 'back', x: 0.5, y: 0.29, region: 'back_upper' }}
        onChange={jest.fn()}
      />,
    );
    expect(screen.getByLabelText('Zezadu: horní část zad')).toBeOnTheScreen();
    await fireEvent.press(screen.getByLabelText('Zepředu'));
    expect(screen.getByLabelText('Zezadu · 1')).toBeOnTheScreen();
  });

  it('shows the missing-place error', async () => {
    await render(
      <BodyPlacePicker point={null} onChange={jest.fn()} error="Ukažte na mapě, kde klíště bylo." />,
    );
    expect(screen.getByText('Ukažte na mapě, kde klíště bylo.')).toBeOnTheScreen();
  });
});
