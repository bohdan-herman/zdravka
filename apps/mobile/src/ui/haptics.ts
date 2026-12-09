import * as Haptics from 'expo-haptics';
import { Platform } from 'react-native';

/** The events of the haptics vocabulary (05 § 4): one meaning per pattern. */
export type HapticEvent =
  | 'arm'
  | 'disarm'
  | 'armSecond'
  | 'doseGiven'
  | 'doseRefused'
  | 'doseAbsent'
  | 'undo'
  | 'pinDrop'
  | 'pinRegion'
  | 'saved'
  | 'saveBlocked'
  | 'inboxAccept'
  | 'inboxFlag'
  | 'inboxNoChanges';

type IosPattern =
  | { kind: 'impact'; style: Haptics.ImpactFeedbackStyle }
  | { kind: 'notification'; type: Haptics.NotificationFeedbackType }
  | { kind: 'selection' };

const impact = (style: Haptics.ImpactFeedbackStyle): IosPattern => ({ kind: 'impact', style });
const notification = (type: Haptics.NotificationFeedbackType): IosPattern => ({ kind: 'notification', type });
const selection: IosPattern = { kind: 'selection' };
const { ImpactFeedbackStyle: Impact, NotificationFeedbackType: Note, AndroidHaptics: Android } = Haptics;

/** 05 § 4, iOS and Android columns. */
export const HAPTICS: Record<HapticEvent, { ios: IosPattern; android: Haptics.AndroidHaptics }> = {
  arm: { ios: impact(Impact.Light), android: Android.Segment_Tick },
  disarm: { ios: selection, android: Android.Segment_Frequent_Tick },
  armSecond: { ios: impact(Impact.Medium), android: Android.Context_Click },
  doseGiven: { ios: notification(Note.Success), android: Android.Confirm },
  doseRefused: { ios: notification(Note.Warning), android: Android.Reject },
  doseAbsent: { ios: impact(Impact.Soft), android: Android.Gesture_End },
  undo: { ios: selection, android: Android.Virtual_Key },
  pinDrop: { ios: impact(Impact.Medium), android: Android.Long_Press },
  pinRegion: { ios: selection, android: Android.Segment_Frequent_Tick },
  saved: { ios: notification(Note.Success), android: Android.Confirm },
  saveBlocked: { ios: notification(Note.Error), android: Android.Reject },
  inboxAccept: { ios: notification(Note.Success), android: Android.Confirm },
  inboxFlag: { ios: impact(Impact.Light), android: Android.Toggle_On },
  inboxNoChanges: { ios: impact(Impact.Soft), android: Android.Gesture_End },
};

/** *Nastavení → Vibrace* (default on); set from the stored setting at start and on change. */
let vibrationEnabled = true;

export function setVibrationEnabled(enabled: boolean): void {
  vibrationEnabled = enabled;
}

/** Plays the event's pattern; never throws (a missing vibrator is not an error). */
export function haptic(event: HapticEvent): void {
  if (!vibrationEnabled) return;
  const pattern = HAPTICS[event];
  const played =
    Platform.OS === 'android'
      ? Haptics.performAndroidHapticsAsync(pattern.android)
      : pattern.ios.kind === 'impact'
        ? Haptics.impactAsync(pattern.ios.style)
        : pattern.ios.kind === 'notification'
          ? Haptics.notificationAsync(pattern.ios.type)
          : Haptics.selectionAsync();
  played.catch(() => undefined);
}
