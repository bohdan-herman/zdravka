import { isRunningInExpoGo } from 'expo';
import { useCallback, useEffect, useState } from 'react';
import { fetchHealth, fetchSessionUser, signInAnonymously } from '../../api/client';
import { readApiBaseUrl } from '../../api/config';
import { openLocalDatabase } from '../../local-db/open-database';

export type DatabaseState =
  | { status: 'opening' }
  | { status: 'ready'; mode: 'encrypted' | 'demo-unencrypted'; cipherVersion: string | null }
  | { status: 'blocked' }
  | { status: 'failed' };

export type ServerState =
  | { status: 'not-configured' }
  | { status: 'checking' }
  | { status: 'online'; version: string }
  | { status: 'unreachable' };

export type SessionState =
  | { status: 'checking' }
  | { status: 'signed-out' }
  | { status: 'signing-in' }
  | { status: 'signed-in' }
  | { status: 'failed' };

function apiBaseUrlOrNull(): string | null {
  try {
    return readApiBaseUrl();
  } catch {
    return null;
  }
}

/** M0 spikes B and C on the device: storage mode, API reachability and device sign-in. */
export function useDiagnostics() {
  const [baseUrl] = useState(apiBaseUrlOrNull);
  const [database, setDatabase] = useState<DatabaseState>({ status: 'opening' });
  const [server, setServer] = useState<ServerState>(
    baseUrl ? { status: 'checking' } : { status: 'not-configured' },
  );
  const [session, setSession] = useState<SessionState>({ status: 'checking' });

  useEffect(() => {
    let active = true;
    openLocalDatabase().then(
      (result) => {
        if (!active) return;
        setDatabase(
          result.status === 'blocked'
            ? { status: 'blocked' }
            : { status: 'ready', mode: result.database.mode, cipherVersion: result.database.cipherVersion },
        );
      },
      () => active && setDatabase({ status: 'failed' }),
    );
    return () => {
      active = false;
    };
  }, []);

  useEffect(() => {
    if (!baseUrl) return;
    let active = true;
    fetchHealth(baseUrl).then(
      (health) => active && setServer({ status: 'online', version: health.version }),
      () => active && setServer({ status: 'unreachable' }),
    );
    fetchSessionUser(baseUrl).then(
      (user) => active && setSession({ status: user ? 'signed-in' : 'signed-out' }),
      () => active && setSession({ status: 'signed-out' }),
    );
    return () => {
      active = false;
    };
  }, [baseUrl]);

  const signIn = useCallback(() => {
    if (!baseUrl) return;
    setSession({ status: 'signing-in' });
    signInAnonymously(baseUrl).then(
      () => setSession({ status: 'signed-in' }),
      () => setSession({ status: 'failed' }),
    );
  }, [baseUrl]);

  return { isExpoGo: isRunningInExpoGo(), database, server, session, signIn, canSignIn: baseUrl !== null };
}
