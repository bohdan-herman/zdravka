import { isRunningInExpoGo } from 'expo';
import type * as BackgroundTaskModule from 'expo-background-task';
import * as TaskManager from 'expo-task-manager';
import { Platform } from 'react-native';
import type { LocalCamp } from '../local-db/camps-repo';
import { getCurrentCamp } from '../local-db/camps-repo';
import { getDeviceId } from '../local-db/device-id';
import { openLocalDatabase, type LocalDb } from '../local-db/open-database';
import { SqliteSyncStore } from '../sync/sqlite-store';
import { apiTransport } from '../sync/transport';
import { syncCamp } from '@zdravka/domain';
import { expoNotificationApi } from './expo-api';
import { remindersForCamp } from './plan';
import { reconcileReminders } from './scheduler';

/** ADR-0009 / M3.5: Android WorkManager runs this at most every 15 minutes, when the OS allows. */
export const REFRESH_TASK = 'zdravka-refresh';
export const REFRESH_MINIMUM_INTERVAL_MIN = 15;

export type RefreshDeps = {
  open: () => Promise<{ db: LocalDb; close: () => Promise<void> } | null>;
  currentCamp: (db: LocalDb) => Promise<LocalCamp | null>;
  sync: (db: LocalDb, camp: LocalCamp) => Promise<void>;
  reschedule: (db: LocalDb, camp: LocalCamp) => Promise<void>;
};

export type RefreshResult = 'refreshed' | 'synced-offline' | 'no-camp' | 'no-database';

/**
 * The background task body: one sync, then the 48 h reminder window is
 * extended from the local database. Both steps are idempotent; a failed sync
 * (no signal) still reschedules, because reminders never need the network.
 */
export async function backgroundRefresh(deps: RefreshDeps): Promise<RefreshResult> {
  const opened = await deps.open();
  if (!opened) return 'no-database';
  try {
    const camp = await deps.currentCamp(opened.db);
    if (!camp) return 'no-camp';
    let synced = true;
    try {
      await deps.sync(opened.db, camp);
    } catch {
      synced = false;
    }
    // Re-read: the sync may have removed the camp (403/410) or changed it.
    const current = await deps.currentCamp(opened.db);
    if (!current) return 'no-camp';
    await deps.reschedule(opened.db, current);
    return synced ? 'refreshed' : 'synced-offline';
  } finally {
    await opened.close();
  }
}

const deviceDeps: RefreshDeps = {
  open: async () => {
    const result = await openLocalDatabase();
    if (result.status !== 'ready') return null;
    return { db: result.database.db, close: () => result.database.sqlite.closeAsync() };
  },
  currentCamp: getCurrentCamp,
  sync: async (db, camp) => {
    await syncCamp(new SqliteSyncStore(db), apiTransport, camp.id, getDeviceId(db));
  },
  reschedule: async (db, camp) => {
    await reconcileReminders(expoNotificationApi, camp.id, remindersForCamp(db, camp));
  },
};

/** Whether this binary can run the task: the Android build, never Expo Go (ADR-0001). */
export function backgroundRefreshAvailable(): boolean {
  return Platform.OS === 'android' && !isRunningInExpoGo();
}

/**
 * Defines and registers the task at startup (global scope, as TaskManager
 * requires). `expo-background-task` is build-only: it is required lazily,
 * after the Expo Go check, so Expo Go never loads it (scripts/expo-go.ts).
 * On iOS the window is extended on start and foreground only.
 */
export function registerBackgroundRefresh(): void {
  if (!backgroundRefreshAvailable()) return;
  // eslint-disable-next-line @typescript-eslint/no-require-imports -- build-only native module, see above
  const BackgroundTask = require('expo-background-task') as typeof BackgroundTaskModule;
  TaskManager.defineTask(REFRESH_TASK, async () => {
    const result = await backgroundRefresh(deviceDeps).catch(() => null);
    return result === null
      ? BackgroundTask.BackgroundTaskResult.Failed
      : BackgroundTask.BackgroundTaskResult.Success;
  });
  void BackgroundTask.registerTaskAsync(REFRESH_TASK, {
    minimumInterval: REFRESH_MINIMUM_INTERVAL_MIN,
  }).catch(() => {
    // Without background time the window is still extended on every start and foreground.
  });
}
