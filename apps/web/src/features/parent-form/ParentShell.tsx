'use client';

import type { ParentContextResponse } from '@zdravka/contracts';
import type { ReactNode } from 'react';
import { Callout, DemoNotice } from '../../ui/form.tsx';
import { Wordmark } from '../../ui/icon.tsx';
import { OFFLINE_BANNER, campRange } from './copy.ts';
import { useOnline } from './useParentLink.ts';

/** 560 column for the form and declaration (B1/B2), 720 for the report (B3, MJ-2). */
const COLUMN = { form: 'max-w-form', report: 'max-w-report' } as const;

/** Static header, demo notice first, offline banner under the header. */
export function ParentShell({
  context,
  width = 'form',
  children,
}: {
  context: ParentContextResponse | null;
  width?: keyof typeof COLUMN;
  children: ReactNode;
}) {
  const online = useOnline();
  const column = `mx-auto ${COLUMN[width]} px-5`;
  return (
    <div className="min-h-dvh bg-canvas">
      <header className="border-b border-border-subtle bg-raised">
        <div className={`${column} flex flex-col gap-0.5 py-3`}>
          <Wordmark />
          {context ? (
            <p className="text-footnote text-fg-secondary">
              {context.camp.name} · {campRange(context.camp.startsOn, context.camp.endsOn)} ·{' '}
              {context.child.firstName}
            </p>
          ) : null}
        </div>
      </header>
      {online ? null : (
        <div className={`${column} pt-3`}>
          {/* Offline is a state, not an error (01 principle 3, mi-W7). */}
          <Callout tone="info" role="status">
            {OFFLINE_BANNER}
          </Callout>
        </div>
      )}
      <main className={`${column} flex flex-col gap-5 pt-4 pb-32 short:pb-8`}>
        <DemoNotice />
        {children}
      </main>
    </div>
  );
}
