import { isRunningInExpoGo } from 'expo';
import * as LocalAuthentication from 'expo-local-authentication';
import { useCallback, useEffect, useRef, useState } from 'react';
import { AppState } from 'react-native';
import { decideLockPolicy, shouldRelock, type DeviceSecurity, type LockPolicy } from '../security/app-lock';

export type LockState =
  | { status: 'checking' }
  | { status: 'locked'; failed: boolean }
  | { status: 'unlocked'; policy: Exclude<LockPolicy, 'no-passcode'> }
  | { status: 'no-passcode' };

async function readDeviceSecurity(): Promise<DeviceSecurity> {
  const level = await LocalAuthentication.getEnrolledLevelAsync();
  if (level === LocalAuthentication.SecurityLevel.NONE) return 'none';
  return level === LocalAuthentication.SecurityLevel.SECRET ? 'passcode' : 'biometric';
}

/**
 * US-20 / ADR-0012 § 3: locked on cold start and after 5 minutes in the
 * background; Face ID / fingerprint with the device passcode as fallback.
 */
async function currentLockState(): Promise<LockState> {
  const policy = decideLockPolicy({ security: await readDeviceSecurity(), isExpoGo: isRunningInExpoGo() });
  if (policy === 'no-passcode') return { status: 'no-passcode' };
  if (policy === 'unavailable-expo-go') return { status: 'unlocked', policy };
  return { status: 'locked', failed: false };
}

export function useAppLock() {
  const [state, setState] = useState<LockState>({ status: 'checking' });
  const backgroundedAt = useRef<number | null>(null);

  const recheck = useCallback(() => {
    void currentLockState().then(setState);
  }, []);

  useEffect(() => {
    let active = true;
    const apply = (next: LockState) => active && setState(next);
    void currentLockState().then(apply);
    const subscription = AppState.addEventListener('change', (next) => {
      if (next === 'background') backgroundedAt.current = Date.now();
      if (next === 'active') {
        if (shouldRelock(backgroundedAt.current, Date.now())) void currentLockState().then(apply);
        backgroundedAt.current = null;
      }
    });
    return () => {
      active = false;
      subscription.remove();
    };
  }, []);

  const unlock = useCallback(async () => {
    const result = await LocalAuthentication.authenticateAsync({
      promptMessage: 'Odemknout Zdravku',
      cancelLabel: 'Zrušit',
      disableDeviceFallback: false,
    });
    if (result.success) {
      setState({ status: 'unlocked', policy: 'gate' });
      return;
    }
    // In Expo Go on some phones authentication itself is not available: the
    // app runs without the lock (demo data only) and says so.
    if (isRunningInExpoGo() && (result.error === 'not_available' || result.error === 'not_enrolled')) {
      setState({ status: 'unlocked', policy: 'unavailable-expo-go' });
      return;
    }
    setState({ status: 'locked', failed: result.error !== 'user_cancel' && result.error !== 'app_cancel' });
  }, []);

  return { state, unlock, recheck };
}
