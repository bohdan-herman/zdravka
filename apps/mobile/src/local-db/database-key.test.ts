import { beforeEach, describe, expect, it, jest } from '@jest/globals';
import * as SecureStore from 'expo-secure-store';
import { DATABASE_KEY_OPTIONS, getOrCreateDatabaseKey } from './database-key';

const mockStored = new Map<string, string>();

jest.mock('expo-secure-store', () => ({
  WHEN_UNLOCKED_THIS_DEVICE_ONLY: 'WHEN_UNLOCKED_THIS_DEVICE_ONLY',
  getItemAsync: jest.fn(async (name: string) => mockStored.get(name) ?? null),
  setItemAsync: jest.fn(async (name: string, value: string) => {
    mockStored.set(name, value);
  }),
}));
jest.mock('expo-crypto', () => ({
  getRandomBytes: (count: number) => Uint8Array.from({ length: count }, (_, i) => i * 7),
}));

describe('getOrCreateDatabaseKey', () => {
  beforeEach(() => {
    mockStored.clear();
    jest.clearAllMocks();
  });

  it('creates a 256-bit key once and reuses it', async () => {
    const first = await getOrCreateDatabaseKey();
    const second = await getOrCreateDatabaseKey();

    expect(first).toMatch(/^[0-9a-f]{64}$/);
    expect(second).toBe(first);
    expect(SecureStore.setItemAsync).toHaveBeenCalledTimes(1);
  });

  it('keeps the key on this device only, without biometric binding', async () => {
    await getOrCreateDatabaseKey();
    expect(SecureStore.setItemAsync).toHaveBeenCalledWith(
      expect.any(String),
      expect.any(String),
      DATABASE_KEY_OPTIONS,
    );
    expect(DATABASE_KEY_OPTIONS).toEqual({ keychainAccessible: SecureStore.WHEN_UNLOCKED_THIS_DEVICE_ONLY });
  });

  it('refuses a malformed stored key instead of using it', async () => {
    mockStored.set('zdravka.database-key.v1', "x'; ATTACH DATABASE");
    await expect(getOrCreateDatabaseKey()).rejects.toThrow('malformed');
  });
});
