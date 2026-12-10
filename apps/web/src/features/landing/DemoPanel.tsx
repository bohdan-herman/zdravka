'use client';

import { useEffect, useRef, useState } from 'react';
import { Button, Callout, DemoNotice } from '../../ui/form.tsx';
import { DEMO_FAILURE_COPY, DemoError, createDemoParentLink, type DemoFailure } from './demo-api.ts';
import { APK_URL, DEMO_ANCHOR } from './links.ts';
import { siteKeyFor } from './turnstile-key.ts';

const SCRIPT_URL = 'https://challenges.cloudflare.com/turnstile/v0/api.js?render=explicit';

type Turnstile = {
  render: (
    container: HTMLElement,
    options: {
      sitekey: string;
      action: string;
      language: string;
      appearance: 'always' | 'execute' | 'interaction-only';
      callback: (token: string) => void;
      'expired-callback': () => void;
      'error-callback': () => void;
      'before-interactive-callback': () => void;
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
  const heading = useRef<HTMLHeadingElement>(null);

  // The landing links jump here (#vyzkouset); move focus to the card's
  // heading so the jump is visible and screen readers land on the demo.
  useEffect(() => {
    const focusIfTarget = () => {
      if (window.location.hash === `#${DEMO_ANCHOR}`) heading.current?.focus({ preventScroll: true });
    };
    focusIfTarget();
    window.addEventListener('hashchange', focusIfTarget);
    return () => window.removeEventListener('hashchange', focusIfTarget);
  }, []);
  const container = useRef<HTMLDivElement>(null);
  const widget = useRef<{ api: Turnstile; id: string } | null>(null);
  const [token, setToken] = useState<string | null>(null);
  const [creating, setCreating] = useState(false);
  // Invisible unless Cloudflare needs the visitor (appearance: interaction-only).
  const [interactive, setInteractive] = useState(false);
  const [failure, setFailure] = useState<DemoFailure | null>(null);
  const [load, setLoad] = useState(0);

  useEffect(() => {
    let active = true;
    loadTurnstile().then(
      (api) => {
        if (!active || !container.current || widget.current) return;
        setFailure(null);
        const id = api.render(container.current, {
          sitekey: siteKeyFor(window.location.hostname),
          action: 'demo_parent_link',
          language: 'cs',
          appearance: 'interaction-only',
          'before-interactive-callback': () => setInteractive(true),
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

  // Back from the demo form, the browser may restore this page from its
  // back/forward cache, frozen mid-"Připravuji…" with a spent token. Start
  // the card over: idle button, fresh Turnstile token for the next click.
  useEffect(() => {
    const restart = (event: PageTransitionEvent) => {
      if (!event.persisted) return;
      setCreating(false);
      setFailure(null);
      setToken(null);
      if (widget.current) widget.current.api.reset(widget.current.id);
    };
    window.addEventListener('pageshow', restart);
    return () => window.removeEventListener('pageshow', restart);
  }, []);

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
    <div
      id={DEMO_ANCHOR}
      className="flex scroll-mt-6 flex-col gap-4 rounded-lg border border-border-subtle bg-raised p-5"
    >
      <div>
        <h3 ref={heading} tabIndex={-1} className="text-title-3 text-fg focus-visible:outline-none">
          Vyzkoušejte si formulář rodiče
        </h3>
        <p className="text-footnote text-fg-secondary">
          Vytvoříme smyšlený tábor a dítě na 24 hodin. Žádné jméno ani e-mail nezadáváte.
        </p>
      </div>
      {/* Collapsed while Turnstile decides invisibly; opens smoothly to the
          widget's 65 px only when it asks the visitor, so nothing jumps. */}
      <div
        ref={container}
        role="group"
        aria-label="Ověření Cloudflare Turnstile"
        data-interactive={interactive}
        className={`overflow-hidden transition-[max-height] duration-200 ease-out motion-reduce:transition-none ${
          interactive ? 'max-h-24' : 'max-h-0'
        }`}
      />
      {!token && !failure && !off ? (
        <p className="text-footnote text-fg-secondary" role="status">
          {interactive ? 'Potvrďte prosím, že nejste robot.' : 'Ověřuji…'}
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
