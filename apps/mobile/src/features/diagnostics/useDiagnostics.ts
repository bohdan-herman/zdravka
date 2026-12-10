import { isRunningInExpoGo } from 'expo';
import { useEffect, useState } from 'react';
import { fetchHealth, fetchSessionUser } from '../../api/client';
import { readApiBaseUrl } from '../../api/config';

export type ServerState =
  | { status: 'not-configured' }
  | { status: 'checking' }
  | { status: 'online'; version: string }
  | { status: 'unreachable' };

export type SessionState = { status: 'checking' } | { status: 'signed-out' } | { status: 'signed-in' };

function apiBaseUrlOrNull(): string | null {
  try {
    return readApiBaseUrl();
  } catch {
    return null;
  }
}

/** Server reachability and the device session, for *Tábor → Diagnostika*. */
export function useDiagnostics() {
  const [baseUrl] = useState(apiBaseUrlOrNull);
  const [server, setServer] = useState<ServerState>(
    baseUrl ? { status: 'checking' } : { status: 'not-configured' },
  );
  const [session, setSession] = useState<SessionState>({ status: 'checking' });

  useEffect(() => {
    if (!baseUrl) return;
    let active = true;
    fetchHealth(baseUrl).then(
      (health) => active && setServer({ status: 'online', version: health.version }),
      () => active && setServer({ status: 'unreachable' }),
    );
    fetchSessionUser().then(
      (user) => active && setSession({ status: user ? 'signed-in' : 'signed-out' }),
      () => active && setSession({ status: 'signed-out' }),
    );
    return () => {
      active = false;
    };
  }, [baseUrl]);

  return { isExpoGo: isRunningInExpoGo(), server, session };
}
