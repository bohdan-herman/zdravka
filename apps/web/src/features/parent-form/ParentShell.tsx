'use client';

import type { ParentContextResponse } from '@zdravka/contracts';
import type { ReactNode } from 'react';
import { Callout, DemoNotice } from '../../ui/form.tsx';
import { OFFLINE_BANNER, campRange } from './copy.ts';
import { useOnline } from './useParentLink.ts';

/** The 560 column of B1/B2: static header, demo notice first, offline banner under the header. */
export function ParentShell({
  context,
  children,
}: {
  context: ParentContextResponse | null;
  children: ReactNode;
}) {
  const online = useOnline();
  return (
    <div className="min-h-dvh bg-canvas">
      <header className="border-b border-border-subtle bg-raised">
        <div className="mx-auto flex max-w-form flex-col gap-0.5 px-5 py-3">
          <p className="text-body font-bold text-accent-fg">
            <span aria-hidden>✚ </span>Zdravka
          </p>
          {context ? (
            <p className="text-footnote text-fg-secondary">
              {context.camp.name} · {campRange(context.camp.startsOn, context.camp.endsOn)} ·{' '}
              {context.child.firstName}
            </p>
          ) : null}
        </div>
      </header>
      {online ? null : (
        <div className="mx-auto max-w-form px-5 pt-3">
          <Callout tone="warning" role="status">
            {OFFLINE_BANNER}
          </Callout>
        </div>
      )}
      <main className="mx-auto flex max-w-form flex-col gap-5 px-5 pt-4 pb-32">
        <DemoNotice />
        {children}
      </main>
    </div>
  );
}
