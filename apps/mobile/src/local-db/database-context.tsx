import { createContext, useCallback, useContext, useEffect, useState, type ReactNode } from 'react';
import { openLocalDatabase, type LocalDatabase } from './open-database';

export type DatabaseState =
  | { status: 'opening' }
  | { status: 'ready'; database: LocalDatabase }
  | { status: 'blocked' }
  | { status: 'failed' };

/** Opens the device database once; `reopen` starts over after a wipe. */
export function useOpenDatabase(): { state: DatabaseState; reopen: () => void } {
  const [state, setState] = useState<DatabaseState>({ status: 'opening' });
  const [attempt, setAttempt] = useState(0);
  useEffect(() => {
    let active = true;
    openLocalDatabase().then(
      (result) => {
        if (!active) return;
        setState(
          result.status === 'blocked'
            ? { status: 'blocked' }
            : { status: 'ready', database: result.database },
        );
      },
      () => active && setState({ status: 'failed' }),
    );
    return () => {
      active = false;
    };
  }, [attempt]);
  const reopen = useCallback(() => {
    setState({ status: 'opening' });
    setAttempt((n) => n + 1);
  }, []);
  return { state, reopen };
}

type DatabaseContextValue = {
  database: LocalDatabase;
  /** Opens a fresh database after a wipe (sign-out, account deletion, revocation). */
  reopen: () => void;
  /** Expo Go on a phone where the lock cannot run (shown in *Tábor → Zabezpečení*). */
  lockUnavailable: boolean;
  isExpoGo: boolean;
};

const DatabaseContext = createContext<DatabaseContextValue | null>(null);

export function DatabaseProvider({ value, children }: { value: DatabaseContextValue; children: ReactNode }) {
  return <DatabaseContext.Provider value={value}>{children}</DatabaseContext.Provider>;
}

/** The open device database. Screens render only inside the app shell, after it opened. */
export function useDatabase(): DatabaseContextValue {
  const value = useContext(DatabaseContext);
  if (!value) throw new Error('useDatabase outside the app shell');
  return value;
}
