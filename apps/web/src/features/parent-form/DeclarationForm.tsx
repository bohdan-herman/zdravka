'use client';

import type { ParentContextResponse } from '@zdravka/contracts';
import { declarationDateError, suggestedDeclarationDate } from '@zdravka/domain';
import { useCallback, useEffect, useRef, useState, type FormEvent } from 'react';
import {
  Button,
  Callout,
  Checkbox,
  DEMO_NOTICE,
  ErrorSummary,
  FieldError,
  TextField,
} from '../../ui/form.tsx';
import { ParentApiError, submit, uploadDocument, type ParentFailure } from './api.ts';
import { FAILURE_COPY, dateTimeOf, endSentence, longDate, onDate, shortDate } from './copy.ts';
import { newId } from './ids.ts';
import { signatureLongEnough, signaturePng, type Stroke } from './signature.ts';
import { SignaturePad } from './SignaturePad.tsx';
import { useOnline } from './useParentLink.ts';

type Statements = { noSymptoms: boolean; noQuarantine: boolean; noKnownContact: boolean };
type Sending =
  | { status: 'idle' }
  | { status: 'sending' }
  | { status: 'queued' }
  | { status: 'failed'; failure: ParentFailure }
  | { status: 'done'; at: string };

const STATEMENTS: { key: keyof Statements; text: string }[] = [
  { key: 'noSymptoms', text: 'nejeví známky akutního onemocnění (horečka, průjem, kašel, vyrážka),' },
  { key: 'noQuarantine', text: 'nemá nařízenou karanténu ani jiné opatření hygienika nebo lékaře,' },
  { key: 'noKnownContact', text: 'nemá za poslední 2 týdny známý kontakt s infekční nemocí.' },
];

export function declarationErrors(
  name: string,
  statements: Statements,
  method: 'drawn' | 'typed',
  strokes: readonly Stroke[],
): Record<string, string> {
  const errors: Record<string, string> = {};
  const missing = STATEMENTS.filter((s) => !statements[s.key]).length;
  if (missing > 0) {
    errors['statement-noSymptoms'] =
      missing === 1 ? 'Zbývá zaškrtnout 1 prohlášení.' : `Zbývá zaškrtnout ${missing} prohlášení.`;
  }
  if (name.trim().length < 2) errors['signer-name'] = 'Napište své jméno a příjmení.';
  if (method === 'drawn' && !signatureLongEnough(strokes)) {
    errors['signature'] = 'Podpis je moc krátký, podepište se prosím celým jménem.';
  }
  return errors;
}

/** B2 — the infection-free declaration (US-15). The server's date decides validity. */
export function DeclarationForm({ token, context }: { token: string; context: ParentContextResponse }) {
  const online = useOnline();
  const { today } = context;
  const { startsOn } = context.camp;
  const dateError = declarationDateError(today, startsOn);
  const firstName = context.child.firstName;

  const [resign, setResign] = useState(false);
  const [name, setName] = useState('');
  const [statements, setStatements] = useState<Statements>({
    noSymptoms: false,
    noQuarantine: false,
    noKnownContact: false,
  });
  const [method, setMethod] = useState<'drawn' | 'typed'>('drawn');
  const [strokes, setStrokes] = useState<Stroke[]>([]);
  const [padSize, setPadSize] = useState({ width: 0, height: 0 });
  const [attempted, setAttempted] = useState(false);
  const [sending, setSending] = useState<Sending>({ status: 'idle' });
  const ids = useRef({ submission: newId(), signature: newId() });
  const summary = useRef<HTMLDivElement>(null);
  const heading = useRef<HTMLHeadingElement>(null);

  const errors = attempted ? declarationErrors(name, statements, method, strokes) : {};

  const send = useCallback(async () => {
    if (!navigator.onLine) {
      setSending({ status: 'queued' });
      return;
    }
    setSending({ status: 'sending' });
    try {
      let signature: { method: 'drawn'; documentId: string } | { method: 'typed' } = { method: 'typed' };
      if (method === 'drawn') {
        const blob = await signaturePng(strokes, padSize.width, padSize.height);
        const documentId = await uploadDocument(token, {
          id: ids.current.signature,
          kind: 'declaration_signature',
          blob,
        });
        signature = { method: 'drawn', documentId };
      }
      const result = await submit(token, {
        clientSubmissionId: ids.current.submission,
        kind: 'declaration',
        payload: {
          schemaVersion: 1,
          declarationDate: today,
          signerName: name.trim(),
          statements: { noSymptoms: true, noQuarantine: true, noKnownContact: true },
          signature,
        },
      });
      setSending({ status: 'done', at: result.submittedAt });
    } catch (error) {
      setSending({ status: 'failed', failure: error instanceof ParentApiError ? error.failure : 'rejected' });
    }
  }, [method, name, padSize, strokes, today, token]);

  useEffect(() => {
    if (sending.status !== 'queued') return;
    const retry = () => void send();
    window.addEventListener('online', retry, { once: true });
    return () => window.removeEventListener('online', retry);
  }, [sending.status, send]);

  useEffect(() => {
    if (sending.status === 'done') heading.current?.focus();
  }, [sending.status]);

  function onSubmit(event: FormEvent) {
    event.preventDefault();
    if (Object.keys(declarationErrors(name, statements, method, strokes)).length > 0) {
      setAttempted(true);
      requestAnimationFrame(() => summary.current?.focus());
      return;
    }
    void send();
  }

  if (dateError === 'too_early') {
    return (
      <section className="flex flex-col gap-4">
        <h1 className="text-title-1 text-fg">Prohlášení o bezinfekčnosti</h1>
        <Callout tone="warning">
          <p className="font-semibold">
            Prohlášení jde podepsat až{' '}
            {endSentence(onDate(suggestedDeclarationDate(today, startsOn), Number(startsOn.slice(0, 4))))}
          </p>
          <p>Zákon chce podpis nejdříve den před odjezdem. Odkaz si nechte, bude fungovat.</p>
        </Callout>
      </section>
    );
  }
  if (dateError === 'too_late') {
    return (
      <section className="flex flex-col gap-4">
        <h1 className="text-title-1 text-fg">Prohlášení o bezinfekčnosti</h1>
        <Callout tone="warning">Prohlášení už podepsat nejde — tábor odjel {shortDate(startsOn)}</Callout>
      </section>
    );
  }
  if (sending.status === 'done') {
    return (
      <section className="flex flex-col gap-3" aria-live="polite">
        <h1 ref={heading} tabIndex={-1} className="text-title-1 text-fg">
          Hotovo, prohlášení dorazilo zdravotníkovi.
        </h1>
        <p className="text-body text-fg-secondary">Podepsáno {dateTimeOf(sending.at)}.</p>
      </section>
    );
  }
  if (context.submitted.declaration && !resign) {
    return (
      <section className="flex flex-col gap-4">
        <h1 className="text-title-1 text-fg">Prohlášení o bezinfekčnosti</h1>
        <Callout tone="success">
          Prohlášení je podepsané ({context.submitted.declarationSigner ?? 'rodič'},{' '}
          {dateTimeOf(context.submitted.declaration)}).
        </Callout>
        <Button variant="outline" onClick={() => setResign(true)}>
          Podepsat znovu
        </Button>
      </section>
    );
  }

  return (
    <form noValidate onSubmit={onSubmit} className="flex flex-col gap-5">
      <h1 ref={heading} tabIndex={-1} className="text-title-1 text-fg">
        Prohlášení o bezinfekčnosti
      </h1>
      <Callout tone="success">
        <p className="font-semibold">{longDate(today)}</p>
        <p>
          {today === startsOn
            ? 'Dnes je den odjezdu — prohlášení platí.'
            : 'Zítra je den odjezdu — prohlášení platí.'}
        </p>
      </Callout>

      <ErrorSummary errors={errors} ref={summary} />

      <fieldset
        className="flex flex-col"
        aria-describedby={errors['statement-noSymptoms'] ? 'statements-error' : undefined}
      >
        <legend className="mb-1 text-body font-semibold text-fg">Prohlašuji, že {firstName}</legend>
        {STATEMENTS.map((statement) => (
          <Checkbox
            key={statement.key}
            id={`statement-${statement.key}`}
            label={statement.text}
            checked={statements[statement.key]}
            invalid={attempted && !statements[statement.key]}
            onChange={(checked) => setStatements((s) => ({ ...s, [statement.key]: checked }))}
          />
        ))}
        {errors['statement-noSymptoms'] ? (
          <FieldError id="statements-error">{errors['statement-noSymptoms']}</FieldError>
        ) : null}
      </fieldset>

      <TextField
        id="signer-name"
        label="Vaše jméno a příjmení"
        autoComplete="name"
        value={name}
        error={errors['signer-name']}
        onChange={(event) => setName(event.target.value)}
      />

      <div id="signature" className="flex flex-col gap-2">
        <p className="text-body font-semibold text-fg">Podpis</p>
        {method === 'drawn' ? (
          <SignaturePad
            strokes={strokes}
            invalid={Boolean(errors['signature'])}
            describedBy={errors['signature'] ? 'signature-error' : undefined}
            onChange={(next, size) => {
              setStrokes(next);
              setPadSize(size);
              ids.current.signature = newId();
            }}
          />
        ) : (
          <p className="rounded-md bg-subtle px-4 py-3 text-body text-fg">
            Podepíšete se jménem výše a zaškrtnutými prohlášeními.
          </p>
        )}
        {errors['signature'] ? <FieldError id="signature-error">{errors['signature']}</FieldError> : null}
        <Button variant="ghost" onClick={() => setMethod(method === 'drawn' ? 'typed' : 'drawn')}>
          {method === 'drawn' ? 'Nemůžu se podepsat prstem' : 'Zpět k podpisu prstem'}
        </Button>
      </div>

      <p className="text-footnote text-fg-secondary">
        Prohlášení vyžaduje zákon č. 258/2000 Sb. (§ 9). Podpisem potvrzujete, že údaje jsou pravdivé.{' '}
        {DEMO_NOTICE}.
      </p>

      {sending.status === 'failed' ? (
        <Callout tone="danger" role="alert">
          {FAILURE_COPY[sending.failure]}
        </Callout>
      ) : null}

      <Button type="submit" size="lg" busy={sending.status === 'sending'}>
        {sending.status === 'sending'
          ? 'Odesílám'
          : !online || sending.status === 'queued'
            ? 'Odeslat, až bude signál'
            : sending.status === 'failed'
              ? 'Zkusit znovu'
              : 'Podepsat a odeslat'}
      </Button>
    </form>
  );
}
