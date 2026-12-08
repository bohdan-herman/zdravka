/**
 * Where the device database may run (ADR-0012 § 1a):
 * - `encrypted`: SQLCipher is linked (Android build) → normal mode;
 * - `demo-unencrypted`: no SQLCipher inside Expo Go (iOS) → demo camps only,
 *   with a persistent banner;
 * - `blocked`: no SQLCipher in a real build → misconfigured binary; the app
 *   refuses to store anything rather than fall back to plaintext.
 */
export type StorageMode = 'encrypted' | 'demo-unencrypted' | 'blocked';

export function decideStorageMode(input: { cipherVersion: string | null; isExpoGo: boolean }): StorageMode {
  if (input.cipherVersion) return 'encrypted';
  return input.isExpoGo ? 'demo-unencrypted' : 'blocked';
}
