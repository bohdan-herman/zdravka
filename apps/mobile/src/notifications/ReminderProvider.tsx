import { router } from 'expo-router';
import * as Notifications from 'expo-notifications';
import { createContext, useCallback, useContext, useEffect, useRef, useState, type ReactNode } from 'react';
import { AppState, Linking } from 'react-native';
import { useCurrentCamp } from '../features/camp/useCurrentCamp';
import { useDatabase } from '../local-db/database-context';
import { useReminderInputsVersion } from './useReminderInputsVersion';
import { ensureDoseChannel, expoNotificationApi } from './expo-api';
import {
  readReminderPermissions,
  requestExactAlarmPermission,
  requestNotificationPermission,
  type ReminderPermissions,
} from './permissions';
import { remindersForCamp } from './plan';
import { reconcileReminders } from './scheduler';

/** Local writes and syncs come in bursts; reschedule once they settle. */
const RESCHEDULE_DEBOUNCE_MS = 500;

type ReminderContextValue = {
  permissions: ReminderPermissions | null;
  /** Call after anything that changes plans, doses or reminder settings. */
  reschedule: () => void;
  askForNotifications: () => Promise<void>;
  askForExactAlarms: () => Promise<void>;
  openSettings: () => void;
};

const ReminderContext = createContext<ReminderContextValue | null>(null);

export function useReminders(): ReminderContextValue {
  const value = useContext(ReminderContext);
  if (!value) throw new Error('useReminders outside ReminderProvider');
  return value;
}

// Reminders arriving while the app is open still show a banner and sound.
Notifications.setNotificationHandler({
  handleNotification: () =>
    Promise.resolve({
      shouldShowBanner: true,
      shouldShowList: true,
      shouldPlaySound: true,
      shouldSetBadge: false,
    }),
});

/**
 * Keeps the device's local notifications equal to the plan (ADR-0009): on
 * start, on foreground, and after every change of plans, doses or settings
 * (the live `version` below). A tap on a reminder opens *Dnes* at its round.
 */
export function ReminderProvider({ children }: { children: ReactNode }) {
  const { database } = useDatabase();
  const { camp } = useCurrentCamp();
  const version = useReminderInputsVersion(camp?.id ?? null);
  const [permissions, setPermissions] = useState<ReminderPermissions | null>(null);
  const timer = useRef<ReturnType<typeof setTimeout> | null>(null);

  const refreshPermissions = useCallback(() => {
    void readReminderPermissions().then(setPermissions);
  }, []);

  const reschedule = useCallback(() => {
    if (!camp) return;
    if (timer.current) clearTimeout(timer.current);
    timer.current = setTimeout(() => {
      void ensureDoseChannel()
        .then(() => reconcileReminders(expoNotificationApi, camp.id, remindersForCamp(database.db, camp)))
        .catch(() => {
          // Scheduling is retried on the next change or foreground; the rounds still show in *Dnes*.
        });
    }, RESCHEDULE_DEBOUNCE_MS);
  }, [camp, database.db]);

  useEffect(() => {
    reschedule();
  }, [reschedule, version]);

  useEffect(() => {
    refreshPermissions();
    const subscription = AppState.addEventListener('change', (state) => {
      if (state !== 'active') return;
      refreshPermissions();
      reschedule();
    });
    return () => {
      subscription.remove();
      if (timer.current) clearTimeout(timer.current);
    };
  }, [refreshPermissions, reschedule]);

  useEffect(() => {
    const subscription = Notifications.addNotificationResponseReceivedListener((response) => {
      const data = response.notification.request.content.data as
        { roundAt?: unknown; type?: unknown } | undefined;
      // A remote push from the Worker (Android build): *Došlé: 1 nové* opens the inbox.
      if (data?.type === 'inbox.new') {
        router.navigate('/inbox');
        return;
      }
      const roundAt = typeof data?.roundAt === 'string' ? data.roundAt : undefined;
      router.navigate({ pathname: '/today', params: roundAt ? { round: roundAt } : {} });
    });
    return () => subscription.remove();
  }, []);

  const value: ReminderContextValue = {
    permissions,
    reschedule,
    askForNotifications: async () => {
      await requestNotificationPermission();
      refreshPermissions();
    },
    askForExactAlarms: async () => {
      await requestExactAlarmPermission();
      refreshPermissions();
    },
    openSettings: () => void Linking.openSettings(),
  };
  return <ReminderContext.Provider value={value}>{children}</ReminderContext.Provider>;
}
