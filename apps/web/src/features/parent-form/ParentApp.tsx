'use client';

import { useState } from 'react';
import { Button, Callout, Skeleton } from '../../ui/form.tsx';
import { FAILURE_COPY } from './copy.ts';
import { DeclarationForm } from './DeclarationForm.tsx';
import { ParentShell } from './ParentShell.tsx';
import { QuestionnaireForm } from './QuestionnaireForm.tsx';
import { useParentLink } from './useParentLink.ts';

/**
 * `/f` (B1, B2): one link per child. While the declaration can be signed
 * the parent chooses; otherwise the questionnaire opens directly.
 */
export function ParentApp() {
  const link = useParentLink();
  const [chosen, setChosen] = useState<'questionnaire' | 'declaration' | null>(null);

  if (link.status === 'loading') {
    return (
      <ParentShell context={null}>
        <p className="sr-only" role="status">
          Načítám formulář
        </p>
        <Skeleton />
      </ParentShell>
    );
  }
  if (link.status === 'failed') {
    return (
      <ParentShell context={null}>
        <Callout
          tone={link.failure === 'invalid_link' || link.failure === 'gone' ? 'warning' : 'danger'}
          role="alert"
        >
          {FAILURE_COPY[link.failure]}
        </Callout>
        {link.failure === 'offline' || link.failure === 'server' ? (
          <Button variant="secondary" onClick={link.reload}>
            Zkusit znovu
          </Button>
        ) : null}
      </ParentShell>
    );
  }

  const { token, context } = link;
  const view = chosen ?? (context.open.declaration ? null : 'questionnaire');
  return (
    <ParentShell context={context}>
      {context.open.report ? (
        <Callout tone="success">
          Zpráva z tábora je připravená.{' '}
          <a href={`/r#t=${token}`} className="font-semibold underline">
            Zobrazit zprávu
          </a>
        </Callout>
      ) : null}
      {view === 'questionnaire' ? (
        context.open.questionnaire ? (
          <QuestionnaireForm token={token} context={context} />
        ) : (
          <Callout tone="info">Tábor skončil, dotazník už poslat nejde.</Callout>
        )
      ) : view === 'declaration' ? (
        <DeclarationForm token={token} context={context} />
      ) : (
        <section className="flex flex-col gap-4">
          <h1 className="text-title-1 text-fg">Co chcete vyplnit?</h1>
          <Button size="lg" onClick={() => setChosen('declaration')}>
            Prohlášení o bezinfekčnosti
          </Button>
          <Button variant="outline" size="lg" onClick={() => setChosen('questionnaire')}>
            Zdravotní dotazník
          </Button>
        </section>
      )}
    </ParentShell>
  );
}
