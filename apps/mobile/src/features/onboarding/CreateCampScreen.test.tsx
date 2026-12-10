import { beforeEach, describe, expect, it, jest } from '@jest/globals';
import { fireEvent, render, screen } from '@testing-library/react-native';
import { AccessibilityInfo } from 'react-native';
import { ApiRequestError } from '../../api/client';
import { haptic } from '../../ui/haptics';
import { CreateCampScreen } from './CreateCampScreen';

const mockCreateCamp = jest.fn<() => Promise<unknown>>();

jest.mock('react-native-safe-area-context', () => ({
  useSafeAreaInsets: () => ({ top: 59, right: 0, bottom: 34, left: 0 }),
}));
jest.mock('expo-router', () => ({
  router: { replace: jest.fn() },
  useNavigation: () => ({ goBack: jest.fn(), getParent: () => null, dispatch: jest.fn() }),
  usePreventRemove: jest.fn(),
}));
jest.mock('@react-native-community/datetimepicker', () => () => null);
jest.mock('../../ui/haptics', () => ({ haptic: jest.fn() }));
jest.mock('../../local-db/database-context', () => ({
  useDatabase: () => ({ database: { mode: 'encrypted', db: {} } }),
}));
jest.mock('../../local-db/camps-repo', () => ({ saveCamp: jest.fn(), setCurrentCamp: jest.fn() }));
jest.mock('../../account/session', () => ({ ensureSignedIn: jest.fn(async () => undefined) }));
jest.mock('../../api/staff', () => ({
  staffApi: {
    updateProfile: jest.fn(async () => undefined),
    createCamp: () => mockCreateCamp(),
  },
}));

beforeEach(() => {
  jest.mocked(haptic).mockClear();
  mockCreateCamp.mockReset();
});

describe('CreateCampScreen', () => {
  // MJ-13: a blocked save says why, buzzes Save blocked and keeps the button in the sticky footer.
  it('blocks an empty form with a haptic and an announcement', async () => {
    const announce = jest.spyOn(AccessibilityInfo, 'announceForAccessibility');
    await render(<CreateCampScreen />);
    await fireEvent.press(screen.getByRole('button', { name: 'Založit' }));
    expect(haptic).toHaveBeenCalledWith('saveBlocked');
    expect(announce).toHaveBeenCalledWith(expect.stringContaining('Napište své jméno'));
    expect(screen.getByText('Napište název tábora (aspoň 2 znaky).')).toBeOnTheScreen();
    expect(mockCreateCamp).not.toHaveBeenCalled();
  });

  // Security review M-2: the daily camp limit has its own text.
  it('names the daily camp limit', async () => {
    mockCreateCamp.mockRejectedValue(new ApiRequestError(429, 'quota_exceeded'));
    await render(<CreateCampScreen />);
    await fireEvent.changeText(screen.getByLabelText('Vaše jméno'), 'Tereza');
    await fireEvent.changeText(screen.getByLabelText('Název tábora'), 'Letní tábor Ořech');
    await fireEvent.press(screen.getByRole('button', { name: 'Založit' }));
    expect(
      await screen.findByText('Dnes jste založili příliš mnoho táborů. Zkuste to zítra.'),
    ).toBeOnTheScreen();
    expect(screen.getByText('Tábor se nepodařilo založit')).toBeOnTheScreen();
  });
});
