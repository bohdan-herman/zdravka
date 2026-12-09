import { describe, expect, it, jest } from '@jest/globals';
import { render, screen } from '@testing-library/react-native';
import { StyleSheet } from 'react-native';
import type { TimelineEntry } from './timeline';
import { TimelineRow } from './TimelineRow';

jest.mock('expo-router', () => ({ router: { push: jest.fn() } }));

const entry = {
  id: 'e1',
  time: '14:05',
  title: 'Úraz',
  lines: ['Odřené koleno'],
  pending: false,
  correctedAt: null,
  correctAs: 'injury',
} as unknown as TimelineEntry;

let mockFontScale = 1;
jest.mock('react-native/Libraries/Utilities/useWindowDimensions', () => ({
  __esModule: true,
  default: () => ({ width: 390, height: 844, scale: 3, fontScale: mockFontScale }),
}));

function layout(fontScale: number) {
  mockFontScale = fontScale;
}

describe('TimelineRow at large text (04 § C 200 %, design mi-M23)', () => {
  it('gives the time a minimum width, not a fixed one, at normal sizes', async () => {
    layout(1);
    await render(<TimelineRow entry={entry} childId="c1" />);
    const time = StyleSheet.flatten(screen.getByTestId('timeline-time').props.style) as Record<
      string,
      unknown
    >;
    expect(time.minWidth).toBe(48);
    expect(time.width).toBeUndefined();
  });

  it('stacks the time above the entry above 150 %', async () => {
    layout(2);
    await render(<TimelineRow entry={entry} childId="c1" />);
    expect(screen.getByTestId('timeline-time').props.style).toBeUndefined();
    const row = screen.getByLabelText(/^14:05, Úraz/);
    const style = StyleSheet.flatten(row.props.style) as { flexDirection: string };
    expect(style.flexDirection).toBe('column');
  });
});
