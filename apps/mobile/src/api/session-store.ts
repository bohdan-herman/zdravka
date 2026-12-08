import * as SecureStore from 'expo-secure-store';

const TOKEN_NAME = 'zdravka.session-token.v1';

/** The bearer token lives only in the Keychain / Keystore, this device only (ADR-0006, T-11). */
const OPTIONS: SecureStore.SecureStoreOptions = {
  keychainAccessible: SecureStore.WHEN_UNLOCKED_THIS_DEVICE_ONLY,
};

export function readSessionToken(): Promise<string | null> {
  return SecureStore.getItemAsync(TOKEN_NAME, OPTIONS);
}

export function saveSessionToken(token: string): Promise<void> {
  return SecureStore.setItemAsync(TOKEN_NAME, token, OPTIONS);
}

export function deleteSessionToken(): Promise<void> {
  return SecureStore.deleteItemAsync(TOKEN_NAME, OPTIONS);
}
