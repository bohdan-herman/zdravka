import { describe, expect, it } from '@jest/globals';
import { decideLockPolicy, LOCK_AFTER_BACKGROUND_MS, shouldRelock } from './app-lock';

describe('decideLockPolicy', () => {
  it('locks whenever the device has a passcode or biometrics', () => {
    expect(decideLockPolicy({ security: 'passcode', isExpoGo: false })).toBe('gate');
    expect(decideLockPolicy({ security: 'biometric', isExpoGo: true })).toBe('gate');
  });

  it('refuses a build on a phone without a screen lock', () => {
    expect(decideLockPolicy({ security: 'none', isExpoGo: false })).toBe('no-passcode');
  });

  it('runs Expo Go without a lock and says so', () => {
    expect(decideLockPolicy({ security: 'none', isExpoGo: true })).toBe('unavailable-expo-go');
  });
});

describe('shouldRelock', () => {
  it('relocks after five minutes in the background, not before', () => {
    expect(shouldRelock(0, LOCK_AFTER_BACKGROUND_MS - 1)).toBe(false);
    expect(shouldRelock(0, LOCK_AFTER_BACKGROUND_MS)).toBe(true);
    expect(shouldRelock(null, LOCK_AFTER_BACKGROUND_MS * 10)).toBe(false);
  });
});
