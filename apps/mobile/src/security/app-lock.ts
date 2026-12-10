/**
 * App lock rules (ADR-0012 § 3, US-20): biometric / passcode gate on cold
 * start and after 5 minutes in the background.
 */
export const LOCK_AFTER_BACKGROUND_MS = 5 * 60 * 1000;

export type DeviceSecurity = 'none' | 'passcode' | 'biometric';

/**
 * - `gate`: lock with Face ID / fingerprint, falling back to the passcode;
 * - `no-passcode`: a build on a phone without any screen lock refuses to show
 *   health data and explains how to set one (A16);
 * - `unavailable-expo-go`: Expo Go on a phone where authentication is not
 *   available; the app runs (demo data only) and says the lock is off.
 */
export type LockPolicy = 'gate' | 'no-passcode' | 'unavailable-expo-go';

export function decideLockPolicy(input: { security: DeviceSecurity; isExpoGo: boolean }): LockPolicy {
  if (input.security !== 'none') return 'gate';
  return input.isExpoGo ? 'unavailable-expo-go' : 'no-passcode';
}

/** True when coming back to the foreground should lock again. */
export function shouldRelock(backgroundedAt: number | null, now: number): boolean {
  return backgroundedAt !== null && now - backgroundedAt >= LOCK_AFTER_BACKGROUND_MS;
}
