import { describe, expect, it } from '@jest/globals';
import type { Reminder } from '@zdravka/domain';
import {
  cancelAllReminders,
  reconcileReminders,
  type NotificationApi,
  type ScheduledReminder,
} from './scheduler';

class FakeNotifications implements NotificationApi {
  held = new Map<string, ScheduledReminder>();
  calls: string[] = [];
  list() {
    return Promise.resolve([...this.held.values()]);
  }
  schedule(reminder: Reminder) {
    this.calls.push(`schedule ${reminder.id}`);
    this.held.set(reminder.id, {
      identifier: reminder.id,
      title: reminder.title,
      body: reminder.body,
      at: Date.parse(reminder.at),
    });
    return Promise.resolve();
  }
  cancel(identifier: string) {
    this.calls.push(`cancel ${identifier}`);
    this.held.delete(identifier);
    return Promise.resolve();
  }
}

const reminder = (id: string, at: string, body = 'Léky pro 3 děti'): Reminder => ({
  id,
  kind: 'round',
  at,
  title: '07:30 · Ranní léky',
  body,
  roundAt: at,
});

describe('reconcileReminders (M3.3)', () => {
  it('schedules what is missing and is idempotent', async () => {
    const api = new FakeNotifications();
    const wanted = [reminder('round:c:1', '2026-07-15T05:30:00.000Z')];
    expect(await reconcileReminders(api, 'c', wanted)).toEqual({ scheduled: 1, cancelled: 0 });
    expect(await reconcileReminders(api, 'c', wanted)).toEqual({ scheduled: 0, cancelled: 0 });
  });

  it('updates a changed count and cancels a recorded round, leaving other notifications alone', async () => {
    const api = new FakeNotifications();
    api.held.set('tick:other', { identifier: 'tick:other', title: null, body: null, at: null });
    await reconcileReminders(api, 'c', [
      reminder('round:c:1', '2026-07-15T05:30:00.000Z'),
      reminder('round:c:2', '2026-07-15T17:30:00.000Z'),
    ]);
    api.calls = [];
    await reconcileReminders(api, 'c', [
      reminder('round:c:1', '2026-07-15T05:30:00.000Z', 'Léky pro 2 děti'),
    ]);
    expect(api.calls).toEqual(['cancel round:c:1', 'cancel round:c:2', 'schedule round:c:1']);
    expect([...api.held.keys()].sort()).toEqual(['round:c:1', 'tick:other']);
  });

  it('cancels every reminder on wipe, tick checks included (M4.3)', async () => {
    const api = new FakeNotifications();
    await reconcileReminders(api, 'c', [
      reminder('round:c:1', '2026-07-15T05:30:00.000Z'),
      { ...reminder('check:c:2026-07-20', '2026-07-20T07:00:00.000Z'), kind: 'check', roundAt: null },
    ]);
    api.held.set('other-app', { identifier: 'other-app', title: null, body: null, at: null });
    await cancelAllReminders(api);
    expect([...api.held.keys()]).toEqual(['other-app']);
  });
});
