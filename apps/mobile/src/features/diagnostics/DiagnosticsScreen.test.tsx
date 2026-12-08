import { beforeEach, describe, expect, it, jest } from '@jest/globals';
import { fireEvent, render, screen } from '@testing-library/react-native';
import { theme } from '@zdravka/tokens/native';
import { isRunningInExpoGo } from 'expo';
import { fetchHealth, fetchSessionUser, signInAnonymously } from '../../api/client';
import { openLocalDatabase, type LocalDatabase } from '../../local-db/open-database';
import { DiagnosticsScreen } from './DiagnosticsScreen';

jest.mock('expo', () => ({ isRunningInExpoGo: jest.fn(() => true) }));
jest.mock('../../local-db/open-database', () => ({ openLocalDatabase: jest.fn() }));
jest.mock('../../api/client', () => ({
  fetchHealth: jest.fn(),
  fetchSessionUser: jest.fn(),
  signInAnonymously: jest.fn(),
}));
jest.mock('../../api/config', () => ({ readApiBaseUrl: () => 'http://192.168.1.20:8787' }));
jest.mock('react-native-safe-area-context', () => ({
  useSafeAreaInsets: () => ({ top: 59, right: 0, bottom: 34, left: 0 }),
}));

function databaseIn(mode: LocalDatabase['mode']) {
  const database = { mode, cipherVersion: mode === 'encrypted' ? '4.6.1 community' : null } as LocalDatabase;
  jest.mocked(openLocalDatabase).mockResolvedValue({ status: 'ready', database });
}

describe('DiagnosticsScreen', () => {
  beforeEach(() => {
    jest.mocked(fetchHealth).mockResolvedValue({ ok: true, version: '0.1.0' });
    jest.mocked(fetchSessionUser).mockResolvedValue(null);
  });

  it('shows the persistent demo banner in Expo Go without encryption', async () => {
    databaseIn('demo-unencrypted');
    await render(<DiagnosticsScreen />);

    expect(await screen.findByText('Nešifrovaný demo režim')).toBeOnTheScreen();
    expect(
      screen.getByText('V Expo Go není databáze v telefonu šifrovaná. Ukázka používá jen smyšlená data.'),
    ).toBeOnTheScreen();
    expect(screen.getByText('Nešifrovaná (Expo Go)')).toBeOnTheScreen();
    expect(await screen.findByText('Dostupný · verze 0.1.0')).toBeOnTheScreen();
  });

  it('keeps the content clear of a translucent header and the navigation bar', async () => {
    databaseIn('demo-unencrypted');
    await render(<DiagnosticsScreen />);
    await screen.findByText('Nešifrovaný demo režim');

    const scroll = screen.getByTestId('diagnostics-scroll');
    expect(scroll.props.contentInsetAdjustmentBehavior).toBe('automatic');
    expect(scroll.props.contentContainerStyle).toMatchObject({ paddingBottom: theme.screenMargin + 34 });
  });

  it('shows no banner when the database is encrypted', async () => {
    jest.mocked(isRunningInExpoGo).mockReturnValue(false);
    databaseIn('encrypted');
    await render(<DiagnosticsScreen />);

    expect(await screen.findByText('Šifrovaná (SQLCipher 4.6.1 community)')).toBeOnTheScreen();
    expect(screen.queryByText('Nešifrovaný demo režim')).not.toBeOnTheScreen();
    expect(screen.getByText('Vlastní build')).toBeOnTheScreen();
  });

  it('refuses to run when a build has no encryption', async () => {
    jest.mocked(openLocalDatabase).mockResolvedValue({ status: 'blocked' });
    await render(<DiagnosticsScreen />);

    expect(await screen.findByRole('header', { name: 'Data v telefonu nelze zašifrovat' })).toBeOnTheScreen();
    expect(screen.queryByRole('button')).not.toBeOnTheScreen();
  });

  it('signs the device in and disables the button afterwards', async () => {
    databaseIn('demo-unencrypted');
    jest.mocked(signInAnonymously).mockResolvedValue({ userId: '0193f0a0-0000-7000-8000-00000000000a' });
    await render(<DiagnosticsScreen />);
    await screen.findByText('Nepřihlášeno');

    await fireEvent.press(screen.getByRole('button', { name: 'Přihlásit zařízení' }));

    expect(await screen.findByText('Přihlášeno')).toBeOnTheScreen();
    expect(screen.getByRole('button', { name: 'Přihlásit zařízení' })).toBeDisabled();
  });

  it('reports a failed sign-in', async () => {
    databaseIn('demo-unencrypted');
    jest.mocked(signInAnonymously).mockRejectedValue(new Error('429'));
    await render(<DiagnosticsScreen />);
    await screen.findByText('Nepřihlášeno');

    await fireEvent.press(screen.getByRole('button', { name: 'Přihlásit zařízení' }));

    expect(await screen.findByText('Přihlášení se nepovedlo')).toBeOnTheScreen();
  });
});
