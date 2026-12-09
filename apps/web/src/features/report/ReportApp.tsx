'use client';

import type { ParentReportResponse } from '@zdravka/contracts';
import { useRef, useState, type FormEvent } from 'react';
import { Button, Callout, ErrorState, ErrorSummary, Skeleton, TextField } from '../../ui/form.tsx';
import { linkFailureCopy, shortDate } from '../parent-form/copy.ts';
import { ParentShell } from '../parent-form/ParentShell.tsx';
import { useParentLink } from '../parent-form/useParentLink.ts';
import { ReportError, fetchReport, type ReportFailure } from './report-api.ts';
import { ReportView } from './ReportView.tsx';
import { birthDateFrom, wrongDateText } from './report-view.ts';

const GATE_COPY: Partial<Record<ReportFailure, string>> = {
  rate_limited: 'Příliš mnoho pokusů. Zkuste to za 15 minut.',
  offline: 'Zprávu se nepodařilo načíst. Zkontrolujte připojení a zkuste to znovu.',
  server: 'Zprávu se nepodařilo načíst. Zkontrolujte připojení a zkuste to znovu.',
};

/** B3 `/r#t=…`: the birth-date gate, then the report. The report lives only in memory. */
export function ReportApp() {
  const link = useParentLink();
  const [report, setReport] = useState<ParentReportResponse | null>(null);
  const [failure, setFailure] = useState<ReportFailure | null>(null);
  const [attemptsLeft, setAttemptsLeft] = useState<number | null>(null);
  const [fieldError, setFieldError] = useState<string | null>(null);
  const [busy, setBusy] = useState(false);
  const summary = useRef<HTMLDivElement>(null);

  if (link.status === 'loading') {
    return (
      <ParentShell context={null} width="report">
        <p className="sr-only" role="status">
          Načítám zprávu
        </p>
        <Skeleton lines={2} />
      </ParentShell>
    );
  }
  if (link.status === 'failed') {
    const copy = linkFailureCopy(link.failure, 'report');
    return (
      <ParentShell context={null} width="report">
        <ErrorState
          icon={link.failure === 'offline' ? 'wifi-off' : 'circle-alert'}
          title={copy.title}
          onRetry={copy.retry ? link.reload : undefined}
        >
          {copy.body}
        </ErrorState>
      </ParentShell>
    );
  }

  const { token, context } = link;
  if (report) {
    return (
      <ParentShell context={context} width="report">
        <ReportView report={report} />
      </ParentShell>
    );
  }
  if (failure === 'locked') {
    // H-2: five wrong dates in 24 h lock the report (not the form) until the medic reissues the link.
    return (
      <ParentShell context={context} width="report">
        <ErrorState icon="lock" title="Zpráva je zamčená">
          Po několika chybných datech narození jsme zprávu zamkli. Požádejte zdravotníka tábora o nový odkaz.
        </ErrorState>
      </ParentShell>
    );
  }
  if (!context.open.report || failure === 'not_published') {
    return (
      <ParentShell context={context} width="report">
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
      setAttemptsLeft(error instanceof ReportError ? error.attemptsLeft : null);
    } finally {
      setBusy(false);
    }
  }

  const message =
    failure === 'wrong_date'
      ? wrongDateText(attemptsLeft)
      : failure
        ? (GATE_COPY[failure] ?? GATE_COPY.server)
        : null;
  return (
    <ParentShell context={context} width="report">
      <form noValidate onSubmit={(event) => void submit(event)} className="flex max-w-form flex-col gap-4">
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
