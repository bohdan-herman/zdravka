import * as Notifications from 'expo-notifications';
import { Platform } from 'react-native';

export type NotificationPermission = 'granted' | 'denied' | 'undetermined';
/** Exact alarms matter on Android 12+ only; elsewhere they are `not-needed`. */
export type ExactAlarmPermission = 'granted' | 'denied' | 'not-needed';

export type ReminderPermissions = { notifications: NotificationPermission; exactAlarm: ExactAlarmPermission };

export async function readReminderPermissions(): Promise<ReminderPermissions> {
  const notifications = await Notifications.getPermissionsAsync();
  let exactAlarm: ExactAlarmPermission = 'not-needed';
  if (Platform.OS === 'android') {
    exactAlarm = (await Notifications.getExactAlarmPermissionsAsync()).granted ? 'granted' : 'denied';
  }
  return {
    notifications: notifications.granted ? 'granted' : notifications.canAskAgain ? 'undetermined' : 'denied',
    exactAlarm,
  };
}

/** `POST_NOTIFICATIONS` on Android 13+, the alert prompt on iOS. */
export async function requestNotificationPermission(): Promise<void> {
  await Notifications.requestPermissionsAsync({
    ios: { allowAlert: true, allowSound: true, allowBadge: false },
  });
}

/** Opens the system screen for `SCHEDULE_EXACT_ALARM` (not `USE_EXACT_ALARM`, ADR-0009). */
export async function requestExactAlarmPermission(): Promise<void> {
  if (Platform.OS === 'android') await Notifications.requestExactAlarmPermissionsAsync();
}
