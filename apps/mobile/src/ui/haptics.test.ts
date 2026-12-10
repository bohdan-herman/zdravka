import { afterEach, describe, expect, it, jest } from '@jest/globals';
import * as Haptics from 'expo-haptics';
import { Platform } from 'react-native';
import { haptic, setVibrationEnabled } from './haptics';

jest.mock('expo-haptics', () => ({
  impactAsync: jest.fn(async () => undefined),
  notificationAsync: jest.fn(async () => undefined),
  selectionAsync: jest.fn(async () => undefined),
  performAndroidHapticsAsync: jest.fn(async () => undefined),
  ImpactFeedbackStyle: { Light: 'light', Medium: 'medium', Soft: 'soft' },
  NotificationFeedbackType: { Success: 'success', Warning: 'warning', Error: 'error' },
  AndroidHaptics: {
    Confirm: 'confirm',
    Reject: 'reject',
    Gesture_End: 'gesture-end',
    Toggle_On: 'toggle-on',
    Context_Click: 'context-click',
    Long_Press: 'long-press',
    Virtual_Key: 'virtual-key',
    Segment_Tick: 'segment-tick',
    Segment_Frequent_Tick: 'segment-frequent-tick',
  },
}));

describe('haptic (05 § 4)', () => {
  afterEach(() => {
    jest.clearAllMocks();
    setVibrationEnabled(true);
    Platform.OS = 'ios';
  });

  it('gives each dose outcome its own iOS pattern', () => {
    Platform.OS = 'ios';
    haptic('doseGiven');
    haptic('doseRefused');
    haptic('doseAbsent');
    haptic('arm');
    haptic('disarm');
    expect(Haptics.notificationAsync).toHaveBeenNthCalledWith(1, Haptics.NotificationFeedbackType.Success);
    expect(Haptics.notificationAsync).toHaveBeenNthCalledWith(2, Haptics.NotificationFeedbackType.Warning);
    expect(Haptics.impactAsync).toHaveBeenNthCalledWith(1, Haptics.ImpactFeedbackStyle.Soft);
    expect(Haptics.impactAsync).toHaveBeenNthCalledWith(2, Haptics.ImpactFeedbackStyle.Light);
    expect(Haptics.selectionAsync).toHaveBeenCalledTimes(1);
  });

  it('uses the Android haptic constants', () => {
    Platform.OS = 'android';
    haptic('doseRefused');
    haptic('saveBlocked');
    expect(Haptics.performAndroidHapticsAsync).toHaveBeenCalledWith(Haptics.AndroidHaptics.Reject);
    expect(Haptics.notificationAsync).not.toHaveBeenCalled();
  });

  it('stays silent when Vibrace is off', () => {
    setVibrationEnabled(false);
    haptic('doseGiven');
    expect(Haptics.notificationAsync).not.toHaveBeenCalled();
  });
});
