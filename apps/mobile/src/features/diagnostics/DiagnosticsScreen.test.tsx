import { beforeEach, describe, expect, it, jest } from '@jest/globals';
import { render, screen } from '@testing-library/react-native';
import { theme } from '@zdravka/tokens/native';
import { isRunningInExpoGo } from 'expo';
import { Platform } from 'react-native';
import { fetchHealth, fetchSessionUser } from '../../api/client';
import { DatabaseProvider } from '../../local-db/database-context';
import type { LocalDatabase } from '../../local-db/open-database';
import { DiagnosticsScreen } from './DiagnosticsScreen';

jest.mock('expo', () => ({
  ...jest.requireActual<object>('expo'),
  isRunningInExpoGo: jest.fn(() => true),
}));
jest.mock('../../api/client', () => ({ fetchHealth: jest.fn(), fetchSessionUser: jest.fn() }));
jest.mock('../../api/config', () => ({ readApiBaseUrl: () => 'http://192.168.1.20:8787' }));
jest.mock('react-native-safe-area-context', () => ({
  useSafeAreaInsets: () => ({ top: 59, right: 0, bottom: 34, left: 0 }),
}));

function renderIn(mode: LocalDatabase['mode']) {
  const database = { mode, cipherVersion: mode === 'encrypted' ? '4.6.1 community' : null } as LocalDatabase;
  return render(
    <DatabaseProvider
      value={{ database, reopen: () => undefined, lockUnavailable: false, isExpoGo: mode !== 'encrypted' }}
    >
      <DiagnosticsScreen />
    </DatabaseProvider>,
  );
}

describe('DiagnosticsScreen', () => {
  beforeEach(() => {
    jest.mocked(fetchHealth).mockResolvedValue({ ok: true, version: '0.1.0' });
    jest.mocked(fetchSessionUser).mockResolvedValue(null);
  });

  it('shows the persistent unencrypted notice in Expo Go', async () => {
    await renderIn('demo-unencrypted');
    expect(await screen.findByText('Nešifrovaný demo režim')).toBeOnTheScreen();
    expect(screen.getByText('Nešifrovaná (Expo Go)')).toBeOnTheScreen();
    expect(await screen.findByText('Dostupný · verze 0.1.0')).toBeOnTheScreen();
  });

  it('shows no notice and the cipher version in a build', async () => {
    jest.mocked(isRunningInExpoGo).mockReturnValue(false);
    await renderIn('encrypted');
    expect(await screen.findByText('Šifrovaná (SQLCipher 4.6.1)')).toBeOnTheScreen();
    expect(screen.queryByText('Nešifrovaný demo režim')).not.toBeOnTheScreen();
    expect(screen.getByText('Samostatná aplikace')).toBeOnTheScreen();
  });

  it('has no sign-in button anymore (onboarding signs in)', async () => {
    await renderIn('demo-unencrypted');
    await screen.findByText('Nepřihlášeno');
    expect(screen.queryByRole('button')).not.toBeOnTheScreen();
  });

  it('adds the bottom inset on Android only (iOS insets the scroll view itself)', async () => {
    await renderIn('demo-unencrypted');
    await screen.findByText('Nepřihlášeno');
    const scroll = screen.getByTestId('diagnostics-scroll');
    expect(scroll.props.contentInsetAdjustmentBehavior).toBe('automatic');
    const expected = theme.screenMargin + (Platform.OS === 'android' ? 34 : 0);
    expect(scroll.props.contentContainerStyle).toMatchObject({ paddingBottom: expected });
  });
});
