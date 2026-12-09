'use client';

import type { ParentReportResponse } from '@zdravka/contracts';
import { useRef, useState, type FormEvent } from 'react';
import { Button, Callout, ErrorSummary, Skeleton, TextField } from '../../ui/form.tsx';
import { FAILURE_COPY, shortDate } from '../parent-form/copy.ts';
import { ParentShell } from '../parent-form/ParentShell.tsx';
import { useParentLink } from '../parent-form/useParentLink.ts';
import { ReportError, fetchReport, type ReportFailure } from './report-api.ts';
import { ReportView } from './ReportView.tsx';
import { birthDateFrom } from './report-view.ts';

const GATE_COPY: Partial<Record<ReportFailure, string>> = {
  wrong_date: 'Datum nesouhlasí. Zkontrolujte ho a zkuste to znovu.',
  rate_limited: 'Příliš mnoho pokusů. Zkuste to za 15 minut.',
  offline: 'Zprávu se nepodařilo načíst. Zkontrolujte připojení a zkuste to znovu.',
  server: 'Zprávu se nepodařilo načíst. Zkontrolujte připojení a zkuste to znovu.',
};

/** B3 `/r#t=…`: the birth-date gate, then the report. The report lives only in memory. */
export function ReportApp() {
  const link = useParentLink();
  const [report, setReport] = useState<ParentReportResponse | null>(null);
  const [failure, setFailure] = useState<ReportFailure | null>(null);
  const [fieldError, setFieldError] = useState<string | null>(null);
  const [busy, setBusy] = useState(false);
  const summary = useRef<HTMLDivElement>(null);

  if (link.status === 'loading') {
    return (
      <ParentShell context={null}>
        <p className="sr-only" role="status">
          Načítám zprávu
        </p>
        <Skeleton lines={2} />
      </ParentShell>
    );
  }
  if (link.status === 'failed') {
    const text =
      link.failure === 'gone'
        ? 'Zpráva už není k dispozici. Data tábora se po 6 měsících podle zákona smazala.'
        : link.failure === 'offline' || link.failure === 'server'
          ? GATE_COPY.offline
          : FAILURE_COPY[link.failure];
    return (
      <ParentShell context={null}>
        <Callout
          tone={link.failure === 'invalid_link' || link.failure === 'gone' ? 'warning' : 'danger'}
          role="alert"
        >
          {text}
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
  if (report) {
    return (
      <ParentShell context={context}>
        <ReportView report={report} />
      </ParentShell>
    );
  }
  if (!context.open.report || failure === 'not_published') {
    return (
      <ParentShell context={context}>
        <Callout tone="info">
          Zpráva bude k dispozici po skončení tábora (od {shortDate(context.camp.endsOn)}).
        </Callout>
      </ParentShell>
    );
  }

  async function submit(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    const data = new FormData(event.currentTarget);
    const field = (name: string) => {
      const value = data.get(name);
      return typeof value === 'string' ? value.trim() : '';
    };
    const birthDate = birthDateFrom(field('day'), field('month'), field('year'));
    setFailure(null);
    if (!birthDate) {
      setFieldError('Zadejte datum narození ve tvaru den, měsíc, rok (například 3. 5. 2015).');
      requestAnimationFrame(() => summary.current?.focus());
      return;
    }
    setFieldError(null);
    setBusy(true);
    try {
      setReport(await fetchReport(token, birthDate));
    } catch (error) {
      setFailure(error instanceof ReportError ? error.failure : 'server');
    } finally {
      setBusy(false);
    }
  }

  const message = failure ? (GATE_COPY[failure] ?? GATE_COPY.server) : null;
  return (
    <ParentShell context={context}>
      <form noValidate onSubmit={(event) => void submit(event)} className="flex flex-col gap-4">
        <h1 className="text-title-1 text-fg">Zpráva z tábora</h1>
        <p className="text-body text-fg">Pro zobrazení zprávy zadejte datum narození dítěte.</p>
        <ErrorSummary errors={fieldError ? { day: fieldError } : {}} ref={summary} />
        {message ? (
          <Callout tone={failure === 'wrong_date' ? 'warning' : 'danger'} role="alert">
            {message}
          </Callout>
        ) : null}
        <fieldset className="flex flex-col gap-2">
          <legend className="sr-only">Datum narození</legend>
          <div className="grid grid-cols-[1fr_1fr_1.5fr] gap-3">
            <TextField id="day" name="day" label="Den" inputMode="numeric" autoComplete="off" maxLength={2} />
            <TextField
              id="month"
              name="month"
              label="Měsíc"
              inputMode="numeric"
              autoComplete="off"
              maxLength={2}
            />
            <TextField
              id="year"
              name="year"
              label="Rok"
              inputMode="numeric"
              autoComplete="off"
              maxLength={4}
            />
          </div>
        </fieldset>
        <Button type="submit" size="lg" busy={busy} disabled={busy}>
          Zobrazit zprávu
        </Button>
      </form>
    </ParentShell>
  );
}
