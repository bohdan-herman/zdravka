import { backoffDelay, syncCamp, SyncHttpError } from '@zdravka/domain';
import { count, eq } from 'drizzle-orm';
import { useLiveQuery } from 'drizzle-orm/expo-sqlite';
import { NetworkStateType, useNetworkState } from 'expo-network';
import { shouldWipeEndedCamp } from '../features/camp/retention';
import { afterSync } from '../features/documents/after-sync';
import { todayIn } from '../ui/format';
import {
  createContext,
  useCallback,
  useContext,
  useEffect,
  useMemo,
  useRef,
  useState,
  type ReactNode,
} from 'react';
import { AppState } from 'react-native';
import { useCurrentCamp } from '../features/camp/useCurrentCamp';
import { useDatabase } from '../local-db/database-context';
import { getDeviceId } from '../local-db/device-id';
import { outbox, syncProblems } from '../local-db/schema';
import { syncPillState, type SyncPillState } from './pill';
import { SqliteSyncStore } from './sqlite-store';
import { apiTransport } from './transport';
import { expoNotificationApi } from '../notifications/expo-api';
import { cancelAllReminders } from '../notifications/scheduler';

/** ADR-0008 § When sync runs. */
export const FOREGROUND_INTERVAL_MS = 15_000;
export const AFTER_WRITE_DELAY_MS = 2_000;

type SyncContextValue = {
  pill: SyncPillState;
  pending: number;
  problems: number;
  lastSyncAt: string | null;
  /** The device has a connection (online-only actions explain themselves when false). */
  online: boolean;
  /** The camp was taken off this device (403/410); *Dnes* shows why before onboarding. */
  removed: boolean;
  /** Runs a sync now (pull to refresh, *Synchronizovat teď*), or after `delayMs` (after a local write). */
  requestSync: (delayMs?: number) => void;
};

const SyncContext = createContext<SyncContextValue | null>(null);

export function useSync(): SyncContextValue {
  const value = useContext(SyncContext);
  if (!value) throw new Error('useSync outside SyncProvider');
  return value;
}

/**
 * One sync loop per device for the current camp: on start, on foreground,
 * when the network returns, 2 s after a local write, every 15 s in the
 * foreground, and on request. Failures retry with backoff; nothing local is
 * ever dropped. A 403/410 wipes the camp (the tabs then return to onboarding).
 */
export function SyncProvider({ children }: { children: ReactNode }) {
  const { database } = useDatabase();
  const { camp } = useCurrentCamp();
  const network = useNetworkState();
  const online = network.isConnected !== false && network.isInternetReachable !== false;
  const campId = camp?.id ?? null;
  const role = camp?.role ?? null;
  const wifi = network.type === NetworkStateType.WIFI;

  const [syncing, setSyncing] = useState(false);
  const [lastAttemptFailed, setLastAttemptFailed] = useState(false);
  const [sessionEnded, setSessionEnded] = useState(false);
  const [removed, setRemoved] = useState(false);
  const [now, setNow] = useState(Date.now);

  const running = useRef(false);
  const again = useRef(false);
  const attempt = useRef(0);
  const timer = useRef<ReturnType<typeof setTimeout> | null>(null);
  /** The latest `run`, for the backoff retry scheduled from inside it. */
  const runLatest = useRef<() => Promise<void>>(() => Promise.resolve());

  const pendingRows = useLiveQuery(
    database.db
      .select({ n: count() })
      .from(outbox)
      .where(eq(outbox.campId, campId ?? '')),
    [campId],
  );
  const problemRows = useLiveQuery(
    database.db
      .select({ n: count() })
      .from(syncProblems)
      .where(eq(syncProblems.campId, campId ?? '')),
    [campId],
  );
  const pending = pendingRows.data[0]?.n ?? 0;
  const pendingKnown = pendingRows.updatedAt !== undefined;
  const endsOn = camp?.endsOn ?? null;
  const timeZone = camp?.timezone ?? null;

  // ADR-0012 § 8: 14 days after the camp, with nothing left to send, its data leaves the device.
  useEffect(() => {
    if (!campId || !endsOn || !timeZone) return;
    if (!shouldWipeEndedCamp(endsOn, todayIn(timeZone), pendingKnown ? pending : null)) return;
    void (async () => {
      await cancelAllReminders(expoNotificationApi).catch(() => undefined);
      await new SqliteSyncStore(database.db).wipeCamp(campId);
    })();
  }, [campId, endsOn, timeZone, pending, pendingKnown, database.db]);
  const problems = problemRows.data[0]?.n ?? 0;

  const run = useCallback(async () => {
    if (!campId) return;
    if (running.current) {
      again.current = true;
      return;
    }
    running.current = true;
    setSyncing(true);
    try {
      do {
        again.current = false;
        const store = new SqliteSyncStore(database.db);
        const outcome = await syncCamp(store, apiTransport, campId, getDeviceId(database.db));
        if (outcome.status === 'removed') {
          // Revoked (403) or purged (410): the camp's data and reminders leave the device.
          await cancelAllReminders(expoNotificationApi).catch(() => undefined);
          setRemoved(true);
          return;
        }
      } while (again.current);
      attempt.current = 0;
      setLastAttemptFailed(false);
      void afterSync(database.db, campId, { role: role ?? 'leader', wifi });
      setSessionEnded(false);
    } catch (error) {
      setLastAttemptFailed(true);
      if (error instanceof SyncHttpError && error.status === 401) {
        setSessionEnded(true);
        return;
      }
      attempt.current += 1;
      if (timer.current) clearTimeout(timer.current);
      timer.current = setTimeout(
        () => void runLatest.current(),
        backoffDelay(attempt.current, Math.random()),
      );
    } finally {
      running.current = false;
      setSyncing(false);
      setNow(Date.now());
    }
  }, [campId, database.db, role, wifi]);

  useEffect(() => {
    runLatest.current = run;
  }, [run]);

  const requestSync = useCallback(
    (delayMs = 0) => {
      if (timer.current) clearTimeout(timer.current);
      timer.current = setTimeout(() => void run(), delayMs);
    },
    [run],
  );

  // Start, connectivity regained, camp switched.
  useEffect(() => {
    if (online) requestSync();
  }, [online, requestSync]);

  // Foreground and the 15 s heartbeat while in the foreground.
  useEffect(() => {
    let interval: ReturnType<typeof setInterval> | null = setInterval(
      () => requestSync(),
      FOREGROUND_INTERVAL_MS,
    );
    const subscription = AppState.addEventListener('change', (state) => {
      if (state === 'active') {
        requestSync();
        interval ??= setInterval(() => requestSync(), FOREGROUND_INTERVAL_MS);
      } else if (interval) {
        clearInterval(interval);
        interval = null;
      }
    });
    return () => {
      subscription.remove();
      if (interval) clearInterval(interval);
      if (timer.current) clearTimeout(timer.current);
    };
  }, [requestSync]);

  // A local write shows up as a new outbox row: push it shortly after.
  useEffect(() => {
    if (pending > 0) requestSync(AFTER_WRITE_DELAY_MS);
  }, [pending, requestSync]);

  const lastSyncAt = camp?.lastSyncAt ?? null;
  const value = useMemo<SyncContextValue>(
    () => ({
      pill: syncPillState({
        online,
        syncing,
        pending,
        problems,
        sessionEnded,
        lastSyncAt,
        lastAttemptFailed,
        now,
      }),
      pending,
      problems,
      lastSyncAt,
      online,
      requestSync,
      removed,
    }),
    [
      online,
      syncing,
      pending,
      problems,
      sessionEnded,
      lastSyncAt,
      lastAttemptFailed,
      now,
      requestSync,
      removed,
    ],
  );
  return <SyncContext.Provider value={value}>{children}</SyncContext.Provider>;
}
