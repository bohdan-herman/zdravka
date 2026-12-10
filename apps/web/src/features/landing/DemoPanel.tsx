'use client';

import { useEffect, useRef, useState } from 'react';
import { Button, Callout, DemoNotice } from '../../ui/form.tsx';
import { DEMO_FAILURE_COPY, DemoError, createDemoParentLink, type DemoFailure } from './demo-api.ts';
import { APK_URL } from './links.ts';

/** Public site key; Cloudflare's always-pass test key when none is configured (local and e2e). */
const CONFIGURED_SITE_KEY = process.env.NEXT_PUBLIC_TURNSTILE_SITE_KEY;
const SITE_KEY =
  CONFIGURED_SITE_KEY !== undefined && CONFIGURED_SITE_KEY !== ''
    ? CONFIGURED_SITE_KEY
    : '1x00000000000000000000AA';
const SCRIPT_URL = 'https://challenges.cloudflare.com/turnstile/v0/api.js?render=explicit';

type Turnstile = {
  render: (
    container: HTMLElement,
    options: {
      sitekey: string;
      action: string;
      language: string;
      callback: (token: string) => void;
      'expired-callback': () => void;
      'error-callback': () => void;
    },
  ) => string;
  reset: (widgetId: string) => void;
};

declare global {
  interface Window {
    turnstile?: Turnstile;
  }
}

function loadTurnstile(): Promise<Turnstile> {
  if (window.turnstile) return Promise.resolve(window.turnstile);
  return new Promise((resolve, reject) => {
    const script = document.createElement('script');
    script.src = SCRIPT_URL;
    script.async = true;
    script.onload = () => (window.turnstile ? resolve(window.turnstile) : reject(new Error('turnstile')));
    script.onerror = () => {
      // A failed script is removed, so the next attempt (back online) loads it afresh.
      script.remove();
      reject(new Error('turnstile'));
    };
    document.head.append(script);
  });
}

/**
 * B4 demo panel (US-24): Turnstile, then a fictional camp for 24 h and its
 * parent form in the same tab. The widget loads only on this page (CSP).
 */
export function DemoPanel() {
  const container = useRef<HTMLDivElement>(null);
  const widget = useRef<{ api: Turnstile; id: string } | null>(null);
  const [token, setToken] = useState<string | null>(null);
  const [creating, setCreating] = useState(false);
  const [failure, setFailure] = useState<DemoFailure | null>(null);
  const [load, setLoad] = useState(0);

  useEffect(() => {
    let active = true;
    loadTurnstile().then(
      (api) => {
        if (!active || !container.current || widget.current) return;
        setFailure(null);
        const id = api.render(container.current, {
          sitekey: SITE_KEY,
          action: 'demo_parent_link',
          language: 'cs',
          callback: (value) => setToken(value),
          'expired-callback': () => setToken(null),
          'error-callback': () => setFailure('turnstile'),
        });
        widget.current = { api, id };
      },
      () => active && setFailure('offline'),
    );
    return () => {
      active = false;
    };
  }, [load]);

  // 04 § B4 offline: the widget reloads when the signal is back (mi-W14).
  useEffect(() => {
    if (failure !== 'offline' || widget.current) return;
    const again = () => setLoad((n) => n + 1);
    window.addEventListener('online', again);
    return () => window.removeEventListener('online', again);
  }, [failure]);

  const off = failure === 'off';

  async function open() {
    if (!token) return;
    setCreating(true);
    setFailure(null);
    try {
      window.location.assign(await createDemoParentLink(token));
    } catch (error) {
      setFailure(error instanceof DemoError ? error.failure : 'server');
      setCreating(false);
      // A token is single-use: get a fresh one for the next try.
      setToken(null);
      if (widget.current) widget.current.api.reset(widget.current.id);
    }
  }

  return (
    <div className="flex flex-col gap-4 rounded-lg border border-border-subtle bg-raised p-5">
      <div>
        <h3 className="text-title-3 text-fg">Vyzkoušejte si formulář rodiče</h3>
        <p className="text-footnote text-fg-secondary">
          Vytvoříme smyšlený tábor a dítě na 24 hodin. Žádné jméno ani e-mail nezadáváte.
        </p>
      </div>
      <div ref={container} role="group" aria-label="Ověření Cloudflare Turnstile" className="min-h-16" />
      {!token && !failure && !off ? (
        <p className="text-footnote text-fg-secondary" role="status">
          Ověřuji…
        </p>
      ) : null}
      {creating ? (
        <p className="text-footnote text-fg-secondary" role="status">
          Připravuji smyšlený tábor…
        </p>
      ) : null}
      {failure ? (
        <Callout tone={failure === 'offline' || off ? 'info' : 'danger'} role="alert">
          {DEMO_FAILURE_COPY[failure]}
          {off ? (
            <>
              {' '}
              <a href={APK_URL} className="font-semibold underline">
                Stáhnout pro Android
              </a>
            </>
          ) : null}
        </Callout>
      ) : null}
      {off ? null : (
        <Button size="lg" disabled={!token || creating} busy={creating} onClick={() => void open()}>
          Otevřít ukázkový formulář
        </Button>
      )}
      <DemoNotice />
    </div>
  );
}
