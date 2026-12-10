'use client';

import type { ParentContextResponse } from '@zdravka/contracts';
import { useCallback, useEffect, useRef, useState, useSyncExternalStore } from 'react';
import { ParentApiError, fetchContext, takeToken, type ParentFailure } from './api.ts';

export type LinkState =
  | { status: 'loading' }
  | { status: 'failed'; failure: ParentFailure }
  | { status: 'ready'; token: string; context: ParentContextResponse };

function sessionStore(): Storage | null {
  try {
    return window.sessionStorage;
  } catch {
    return null;
  }
}

/**
 * Reads the token from `#t=…` once, drops it from the address bar (L-8) and
 * loads the parent context (B1 loading and unrecoverable states).
 */
export function useParentLink(): LinkState & { reload: () => void } {
  const [state, setState] = useState<LinkState>({ status: 'loading' });
  const [attempt, setAttempt] = useState(0);
  const taken = useRef<string | null | undefined>(undefined);

  useEffect(() => {
    taken.current ??= takeToken(window.location, window.history, sessionStore());
    const token = taken.current;
    let active = true;
    const load = token ? fetchContext(token) : Promise.reject(new ParentApiError('invalid_link'));
    load.then(
      (context) => active && token !== null && setState({ status: 'ready', token, context }),
      (error: unknown) =>
        active &&
        setState({ status: 'failed', failure: error instanceof ParentApiError ? error.failure : 'server' }),
    );
    return () => {
      active = false;
    };
  }, [attempt]);

  const reload = useCallback(() => {
    setState({ status: 'loading' });
    setAttempt((n) => n + 1);
  }, []);
  return { ...state, reload };
}

function subscribe(onChange: () => void) {
  window.addEventListener('online', onChange);
  window.addEventListener('offline', onChange);
  return () => {
    window.removeEventListener('online', onChange);
    window.removeEventListener('offline', onChange);
  };
}

/** `navigator.onLine`, live; the static prerender assumes online. */
export function useOnline(): boolean {
  return useSyncExternalStore(
    subscribe,
    () => navigator.onLine,
    () => true,
  );
}
