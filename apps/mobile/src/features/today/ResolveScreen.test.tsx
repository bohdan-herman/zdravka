import { beforeEach, describe, expect, it, jest } from '@jest/globals';
import { fireEvent, render, screen } from '@testing-library/react-native';
import * as Haptics from 'expo-haptics';
import { router } from 'expo-router';
import { AccessibilityInfo } from 'react-native';
import type { LocalCamp } from '../../local-db/camps-repo';
import { appendDiaryEntry } from '../diary/diary-repo';
import { OUTCOME_MISSING, ResolveScreen } from './ResolveScreen';

jest.mock('expo-router', () => ({ router: { back: jest.fn() } }));
jest.mock('expo-haptics', () => ({
  notificationAsync: jest.fn(() => Promise.resolve()),
  NotificationFeedbackType: { Success: 'success', Error: 'error', Warning: 'warning' },
  ImpactFeedbackStyle: {},
  AndroidHaptics: {},
}));
jest.mock('react-native-safe-area-context', () => ({
  useSafeAreaInsets: () => ({ top: 0, right: 0, bottom: 0, left: 0 }),
}));
jest.mock('../../local-db/database-context', () => ({ useDatabase: () => ({ database: { db: {} } }) }));
jest.mock('../../ui/Toast', () => ({ useToast: () => ({ show: jest.fn() }) }));
jest.mock('../diary/diary-repo', () => ({ appendDiaryEntry: jest.fn() }));
let mockSlotGone = false;
jest.mock('./useSlot', () => {
  const given = {
    id: 'd1',
    status: 'given',
    recordedAt: '2026-07-15T17:34:00.000Z',
    recordedByName: 'Tereza',
    deviceId: 'p',
  };
  return {
    useSlot: () => ({
      loaded: true,
      plan: mockSlotGone ? null : { drugName: 'Zyrtec', doseText: '1 tableta' },
      child: { id: 'c1', firstName: 'Tomáš', lastName: 'Novák', groupName: 'Lišky', guardianName: null },
      state: { givenEvents: [given, { ...given, id: 'd2', recordedByName: 'Jirka' }], history: [] },
      reviews: [],
    }),
  };
});

const camp = { id: 'k1', timezone: 'Europe/Prague' } as LocalCamp;

describe('ResolveScreen (04 § A3, design B-1)', () => {
  beforeEach(() => {
    jest.mocked(appendDiaryEntry).mockClear();
    mockSlotGone = false;
  });

  it('shows the gone state with Zavřít when the medicine or child is gone (mi-M10)', async () => {
    mockSlotGone = true;
    await render(<ResolveScreen camp={camp} planId="p1" slotAt="2026-07-15T17:30:00.000Z" />);
    expect(screen.getByText('Lék nebo dítě už v táboře není.')).toBeOnTheScreen();
    await fireEvent.press(screen.getByRole('button', { name: 'Zavřít' }));
    expect(router.back).toHaveBeenCalled();
  });

  it('starts with no outcome chosen', async () => {
    await render(<ResolveScreen camp={camp} planId="p1" slotAt="2026-07-15T17:30:00.000Z" />);
    for (const radio of screen.getAllByRole('radio')) {
      expect(radio.props.accessibilityState).toEqual({ checked: false });
    }
  });

  it('blocks a save without a choice: inline error, haptic, announcement, nothing written', async () => {
    const announce = jest.spyOn(AccessibilityInfo, 'announceForAccessibility');
    await render(<ResolveScreen camp={camp} planId="p1" slotAt="2026-07-15T17:30:00.000Z" />);
    await fireEvent.press(screen.getByText('Uložit rozhodnutí'));
    expect(screen.getByText(OUTCOME_MISSING)).toBeOnTheScreen();
    expect(Haptics.notificationAsync).toHaveBeenCalledWith(Haptics.NotificationFeedbackType.Error);
    expect(announce).toHaveBeenCalledWith(OUTCOME_MISSING);
    expect(appendDiaryEntry).not.toHaveBeenCalled();
  });

  it('saves once a person chose', async () => {
    await render(<ResolveScreen camp={camp} planId="p1" slotAt="2026-07-15T17:30:00.000Z" />);
    await fireEvent.press(screen.getByRole('radio', { name: 'Podána jedna dávka' }));
    expect(screen.getByRole('radio', { name: 'Podána jedna dávka' }).props.accessibilityState).toEqual({
      checked: true,
    });
    await fireEvent.press(screen.getByText('Uložit rozhodnutí'));
    expect(appendDiaryEntry).toHaveBeenCalledWith(
      expect.anything(),
      expect.objectContaining({ kind: 'dose_review', data: { outcome: 'one_dose_given' } }),
    );
  });
});
