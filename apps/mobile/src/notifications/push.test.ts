import { describe, expect, it, jest } from '@jest/globals';
import { registerForPush, wantsPushToken, type PushDeps } from './push';

function deps(overrides: Partial<PushDeps> = {}): PushDeps {
  return {
    platform: 'android',
    isExpoGo: false,
    appVersion: '0.1.0',
    deviceId: '0193a000-0000-7000-8000-000000000001',
    projectId: 'project',
    permissionGranted: () => Promise.resolve(true),
    ensureChannel: () => Promise.resolve(),
    getToken: () => Promise.resolve('ExponentPushToken[abcdefghijkl]'),
    register: jest.fn<PushDeps['register']>().mockResolvedValue(undefined),
    ...overrides,
  };
}

describe('push registration (M5.6)', () => {
  it('asks for a token only in the Android build with permission', () => {
    expect(wantsPushToken({ platform: 'android', isExpoGo: false, granted: true })).toBe(true);
    expect(wantsPushToken({ platform: 'android', isExpoGo: true, granted: true })).toBe(false);
    expect(wantsPushToken({ platform: 'ios', isExpoGo: false, granted: true })).toBe(false);
    expect(wantsPushToken({ platform: 'android', isExpoGo: false, granted: false })).toBe(false);
  });

  it('registers the device with or without a token', async () => {
    const withToken = deps();
    expect(await registerForPush(withToken)).toBe('token');
    expect(withToken.register).toHaveBeenCalledWith(withToken.deviceId, {
      platform: 'android',
      appVersion: '0.1.0',
      pushToken: 'ExponentPushToken[abcdefghijkl]',
    });
    const failing = deps({ getToken: () => Promise.reject(new Error('no FCM')) });
    expect(await registerForPush(failing)).toBe('no-token');
    expect(failing.register).toHaveBeenCalledWith(
      failing.deviceId,
      expect.objectContaining({ pushToken: null }),
    );
  });
});
