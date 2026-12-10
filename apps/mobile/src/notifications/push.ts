import type { RegisterDeviceRequest } from '@zdravka/contracts';

/**
 * Remote push (ADR-0009, M5.6) exists only in the Android build: Expo Go
 * has no remote push on Android, and iOS has no Apple account. Everywhere
 * the device is still registered (platform, version) without a token.
 */
export function wantsPushToken(input: { platform: string; isExpoGo: boolean; granted: boolean }): boolean {
  return input.platform === 'android' && !input.isExpoGo && input.granted;
}

export type PushDeps = {
  platform: 'ios' | 'android';
  isExpoGo: boolean;
  appVersion: string;
  deviceId: string;
  projectId: string | null;
  permissionGranted: () => Promise<boolean>;
  ensureChannel: () => Promise<void>;
  getToken: (projectId: string) => Promise<string>;
  register: (deviceId: string, input: RegisterDeviceRequest) => Promise<void>;
};

/** Registers this installation; a token failure still registers the device (push is only a hint). */
export async function registerForPush(deps: PushDeps): Promise<'token' | 'no-token'> {
  let pushToken: string | null = null;
  const granted = await deps.permissionGranted();
  if (deps.projectId && wantsPushToken({ platform: deps.platform, isExpoGo: deps.isExpoGo, granted })) {
    try {
      await deps.ensureChannel();
      pushToken = await deps.getToken(deps.projectId);
    } catch {
      pushToken = null;
    }
  }
  await deps.register(deps.deviceId, { platform: deps.platform, appVersion: deps.appVersion, pushToken });
  return pushToken ? 'token' : 'no-token';
}
