import { describe, expect, it, jest } from '@jest/globals';
import { ApiRequestError, NetworkError } from '../../api/client';
import { joinErrorText } from './JoinScreen';

jest.mock('expo-camera', () => ({ CameraView: () => null, useCameraPermissions: () => [null, jest.fn()] }));
jest.mock('expo-haptics', () => ({
  notificationAsync: jest.fn(),
  NotificationFeedbackType: { Success: 'success' },
}));

describe('joinErrorText', () => {
  it('explains an invalid invite without saying why (no oracle)', () => {
    expect(joinErrorText(new ApiRequestError(404, 'invalid_invite'))).toBe(
      'Pozvánka už neplatí. Požádejte zdravotníka o novou.',
    );
  });

  it('explains the Expo Go demo-only rule', () => {
    expect(joinErrorText(new ApiRequestError(409, 'not_demo_camp'))).toMatch(/ukázkovému táboru/);
  });

  it('tells an offline user to wait for signal', () => {
    expect(joinErrorText(new NetworkError())).toMatch(/offline/);
  });
});
