import type { Reminder } from '@zdravka/domain';
import * as Notifications from 'expo-notifications';
import { AndroidImportance, AndroidNotificationVisibility } from 'expo-notifications';
import { Platform } from 'react-native';
import type { NotificationApi, ScheduledReminder } from './scheduler';

/** The Android channel for dose reminders (ADR-0009): high importance, its own switch in system settings. */
export const DOSE_CHANNEL = 'doses';

export async function ensureDoseChannel(): Promise<void> {
  if (Platform.OS !== 'android') return;
  await Notifications.setNotificationChannelAsync(DOSE_CHANNEL, {
    name: 'Léky',
    description: 'Připomínky kol léků a dětí, které nebyly na místě.',
    importance: AndroidImportance.HIGH,
    // The text holds counts and times only, so it may show on the lock screen.
    lockscreenVisibility: AndroidNotificationVisibility.PUBLIC,
  });
}

/** The channel the Worker's *Došlé* pushes use (`channelId: 'inbox'`); the text never names a child. */
export const INBOX_CHANNEL = 'inbox';

export async function ensureInboxChannel(): Promise<void> {
  if (Platform.OS !== 'android') return;
  await Notifications.setNotificationChannelAsync(INBOX_CHANNEL, {
    name: 'Došlé',
    description: 'Nové formuláře od rodičů.',
    importance: AndroidImportance.DEFAULT,
    lockscreenVisibility: AndroidNotificationVisibility.PUBLIC,
  });
}

function triggerTime(trigger: unknown): number | null {
  if (typeof trigger !== 'object' || trigger === null) return null;
  const value =
    (trigger as { value?: unknown; date?: unknown }).value ?? (trigger as { date?: unknown }).date;
  if (typeof value === 'number') return value;
  if (typeof value === 'string' || value instanceof Date) return new Date(value).getTime();
  return null;
}

export const expoNotificationApi: NotificationApi = {
  async list(): Promise<ScheduledReminder[]> {
    const requests = await Notifications.getAllScheduledNotificationsAsync();
    return requests.map((request) => ({
      identifier: request.identifier,
      title: request.content.title,
      body: request.content.body,
      at: triggerTime(request.trigger),
    }));
  },
  async schedule(reminder: Reminder) {
    await Notifications.scheduleNotificationAsync({
      identifier: reminder.id,
      content: {
        title: reminder.title,
        body: reminder.body,
        // Only where a tap leads; never a name or a health detail (T-04).
        data: { roundAt: reminder.roundAt },
        sound: 'default',
        priority: Notifications.AndroidNotificationPriority.HIGH,
      },
      trigger: {
        type: Notifications.SchedulableTriggerInputTypes.DATE,
        date: new Date(reminder.at),
        channelId: DOSE_CHANNEL,
      },
    });
  },
  async cancel(identifier: string) {
    await Notifications.cancelScheduledNotificationAsync(identifier);
  },
};
