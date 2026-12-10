import type { Reminder } from '@zdravka/domain';

/** What the scheduler needs from the OS (expo-notifications on the phone, a fake in tests). */
export type ScheduledReminder = {
  identifier: string;
  title: string | null;
  body: string | null;
  at: number | null;
};

export type NotificationApi = {
  list(): Promise<ScheduledReminder[]>;
  schedule(reminder: Reminder): Promise<void>;
  cancel(identifier: string): Promise<void>;
};

const PREFIXES = ['round:', 'again:', 'safety:', 'check:'] as const;

function isReminderId(identifier: string): boolean {
  return PREFIXES.some((prefix) => identifier.startsWith(prefix));
}

function belongsTo(identifier: string, campId: string): boolean {
  return PREFIXES.some((prefix) => identifier.startsWith(`${prefix}${campId}`));
}

function unchanged(scheduled: ScheduledReminder, wanted: Reminder): boolean {
  return (
    scheduled.title === wanted.title &&
    scheduled.body === wanted.body &&
    scheduled.at === Date.parse(wanted.at)
  );
}

/**
 * Makes the OS hold exactly `wanted` for this camp (ADR-0009): reminders no
 * longer wanted or with changed text or time are cancelled, missing ones
 * scheduled. Deterministic ids make it idempotent; other apps' or other
 * features' notifications are never touched.
 */
export async function reconcileReminders(
  api: NotificationApi,
  campId: string,
  wanted: readonly Reminder[],
): Promise<{ scheduled: number; cancelled: number }> {
  const current = (await api.list()).filter((n) => belongsTo(n.identifier, campId));
  const byId = new Map(current.map((n) => [n.identifier, n]));
  const wantedIds = new Set(wanted.map((r) => r.id));
  let cancelled = 0;
  let scheduled = 0;
  for (const existing of current) {
    const want = wanted.find((r) => r.id === existing.identifier);
    if (!wantedIds.has(existing.identifier) || (want && !unchanged(existing, want))) {
      await api.cancel(existing.identifier);
      byId.delete(existing.identifier);
      cancelled += 1;
    }
  }
  for (const reminder of wanted) {
    if (byId.has(reminder.id)) continue;
    await api.schedule(reminder);
    scheduled += 1;
  }
  return { scheduled, cancelled };
}

/** Sign-out, account deletion, removal from a camp: no reminder may outlive the data. */
export async function cancelAllReminders(api: NotificationApi): Promise<void> {
  for (const n of await api.list()) {
    if (isReminderId(n.identifier)) await api.cancel(n.identifier);
  }
}
