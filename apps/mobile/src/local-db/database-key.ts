import { getRandomBytes } from 'expo-crypto';
import * as SecureStore from 'expo-secure-store';

const KEY_NAME = 'zdravka.database-key.v1';
const KEY_BYTES = 32;
const HEX_KEY = /^[0-9a-f]{64}$/;

/**
 * Keychain / Keystore, readable only while the device is unlocked, never
 * synced or restored to another device. Not bound to biometrics: a new
 * fingerprint must not make unsynced records unreadable (ADR-0012 § 2).
 */
export const DATABASE_KEY_OPTIONS: SecureStore.SecureStoreOptions = {
  keychainAccessible: SecureStore.WHEN_UNLOCKED_THIS_DEVICE_ONLY,
};

/** The SQLCipher key as 64 hex characters; created with 256 random bits on first use. */
export async function getOrCreateDatabaseKey(): Promise<string> {
  const stored = await SecureStore.getItemAsync(KEY_NAME, DATABASE_KEY_OPTIONS);
  if (stored !== null) {
    if (!HEX_KEY.test(stored)) throw new Error('The stored database key is malformed.');
    return stored;
  }
  const key = Array.from(getRandomBytes(KEY_BYTES), (byte) => byte.toString(16).padStart(2, '0')).join('');
  await SecureStore.setItemAsync(KEY_NAME, key, DATABASE_KEY_OPTIONS);
  return key;
}

/** *Odhlásit* / *Smazat účet*: without the key the old database file is unreadable (ADR-0012 § 8). */
export function deleteDatabaseKey(): Promise<void> {
  return SecureStore.deleteItemAsync(KEY_NAME, DATABASE_KEY_OPTIONS);
}
