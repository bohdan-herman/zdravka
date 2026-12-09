'use client';

import { INSURERS, type ParentContextResponse } from '@zdravka/contracts';
import { useCallback, useEffect, useRef, useState, type FormEvent } from 'react';
import {
  Button,
  Callout,
  ErrorSummary,
  FieldError,
  TextArea,
  TextField,
  fieldBorder,
} from '../../ui/form.tsx';
import { Icon } from '../../ui/icon.tsx';
import { ParentApiError, submit, uploadDocument, type ParentFailure } from './api.ts';
import { FAILURE_COPY, campRange, dateTimeOf, timeOf } from './copy.ts';
import { clearDraft, draftKey, loadDraft, saveDraft } from './draft.ts';
import { newId } from './ids.ts';
import { compressPhoto } from './image.ts';
import { MedicinesStep } from './MedicinesStep.tsx';
import {
  INSURER_OPTIONS,
  STEPS,
  emptyQuestionnaire,
  firstInvalidStep,
  isQuestionnaireDraft,
  toPayload,
  validateStep,
  type QuestionnaireDraft,
  type UploadDraft,
} from './questionnaire.ts';
import { compressedTooBig, documentStatus, fileProblem, fileProblemText, reviewStatus } from './uploads.ts';
import { useOnline } from './useParentLink.ts';
import { useStepHistory } from './useStepHistory.ts';

type Sending =
  | { status: 'idle' }
  | { status: 'sending' }
  | { status: 'queued' }
  | { status: 'failed'; failure: ParentFailure }
  | { status: 'done'; at: string };

const HEADINGS = (name: string) => [
  'Jak se vám ozveme?',
  `Co bychom měli vědět o zdraví – ${name}?`,
  `Jaké léky bude ${name} na táboře brát?`,
  'Posudek o zdravotní způsobilosti',
  'Zkontrolujte odpovědi',
];

/** B1 — the parent questionnaire (US-14): five steps, autosave, uploads, offline queue. */
export function QuestionnaireForm({ token, context }: { token: string; context: ParentContextResponse }) {
  const { step, goTo, heading } = useStepHistory();
  const online = useOnline();
  const [key, setKey] = useState<string | null>(null);
  const [draft, setDraft] = useState<QuestionnaireDraft>(() => emptyQuestionnaire());
  const [savedAt, setSavedAt] = useState<number | null>(null);
  const [resumedStep, setResumedStep] = useState<number | null>(null);
  const [attempted, setAttempted] = useState<ReadonlySet<number>>(new Set());
  const [uploadError, setUploadError] = useState<string | null>(null);
  const [sending, setSending] = useState<Sending>({ status: 'idle' });
  const summary = useRef<HTMLDivElement>(null);
  /** MJ-1: the prepared bytes of each document stay in memory for a retry (never in storage). */
  const blobs = useRef(new Map<string, Blob>());
  const [held, setHeld] = useState<ReadonlySet<string>>(new Set());
  const hold = useCallback((id: string, blob: Blob | null) => {
    if (blob) blobs.current.set(id, blob);
    else blobs.current.delete(id);
    setHeld(new Set(blobs.current.keys()));
  }, []);
  const firstName = context.child.firstName;

  // Restore a draft younger than 24 h; an upload cut off by closing the page has failed.
  useEffect(() => {
    let active = true;
    void draftKey('questionnaire', token).then((storageKey) => {
      if (!active) return;
      const restored = loadDraft(window.localStorage, storageKey, isQuestionnaireDraft);
      if (restored) {
        setDraft({
          ...restored.value,
          documents: restored.value.documents.map((doc) =>
            doc.status === 'stored' ? doc : { ...doc, status: 'failed' as const },
          ),
        });
        setSavedAt(restored.savedAt);
        setResumedStep(restored.step);
        goTo(restored.step);
      }
      setKey(storageKey);
    });
    return () => {
      active = false;
    };
  }, [token, goTo]);

  const update = useCallback(
    (patch: Partial<QuestionnaireDraft>) => {
      setDraft((current) => ({ ...current, ...patch }));
      if (key) setSavedAt(Date.now());
    },
    [key],
  );

  // The one place the draft is stored: after an edit and on every step change, so a
  // reload resumes on the step the parent left. Nothing is stored before the first edit.
  useEffect(() => {
    if (key && savedAt !== null) saveDraft(window.localStorage, key, step, draft, savedAt);
  }, [key, step, draft, savedAt]);

  const setDocument = useCallback(
    (id: string, patch: Partial<UploadDraft>) =>
      setDraft((current) => ({
        ...current,
        documents: current.documents.map((doc) => (doc.id === id ? { ...doc, ...patch } : doc)),
      })),
    [],
  );

  const errors = attempted.has(step) ? validateStep(step, draft) : {};

  const removeDocument = useCallback(
    (id: string) => {
      hold(id, null);
      setDraft((current) => ({ ...current, documents: current.documents.filter((doc) => doc.id !== id) }));
      if (key) setSavedAt(Date.now());
    },
    [hold, key],
  );

  /** Announce + PUT; the id is the client's, so a retry of the same document is safe. */
  const upload = useCallback(
    async (id: string, blob: Blob) => {
      setDocument(id, { status: 'uploading' });
      try {
        await uploadDocument(token, { id, kind: 'health_certificate', blob });
        hold(id, null);
        setDocument(id, { status: 'stored' });
        setUploadError(null);
      } catch (error) {
        const failure = error instanceof ParentApiError ? error.failure : 'server';
        if (failure === 'too_many_documents') {
          // M-1: the server's per-link cap; retrying cannot help.
          removeDocument(id);
          setUploadError(FAILURE_COPY.too_many_documents);
          return;
        }
        setDocument(id, { status: 'failed' });
        setUploadError(
          failure === 'offline'
            ? 'Spojení spadlo. Zkusíme to znovu, až bude signál — formulář se neztratí.'
            : 'Posudek se nepodařilo nahrát. Zkuste to znovu.',
        );
      }
    },
    [hold, removeDocument, setDocument, token],
  );

  async function addFile(file: File) {
    setUploadError(null);
    const problem = fileProblem(file);
    if (problem) {
      setUploadError(fileProblemText(problem));
      return;
    }
    const id = newId();
    update({ documents: [...draft.documents, { id, name: file.name, status: 'compressing' }] });
    let blob: Blob;
    try {
      blob = file.type === 'application/pdf' ? file : await compressPhoto(file);
    } catch {
      removeDocument(id);
      setUploadError(fileProblemText({ kind: 'wrong_type' }));
      return;
    }
    const tooBig = compressedTooBig(blob);
    if (tooBig) {
      removeDocument(id);
      setUploadError(fileProblemText(tooBig));
      return;
    }
    hold(id, blob);
    await upload(id, blob);
  }

  const retry = useCallback(
    (id: string) => {
      const blob = blobs.current.get(id);
      if (blob) void upload(id, blob);
    },
    [upload],
  );

  // MJ-1: failed documents whose bytes are still here go again when the signal is back.
  const failedIds = draft.documents
    .filter((doc) => doc.status === 'failed')
    .map((doc) => doc.id)
    .join(',');
  useEffect(() => {
    if (failedIds === '') return;
    const again = () => failedIds.split(',').forEach(retry);
    window.addEventListener('online', again);
    return () => window.removeEventListener('online', again);
  }, [failedIds, retry]);

  const send = useCallback(async () => {
    if (!navigator.onLine) {
      setSending({ status: 'queued' });
      return;
    }
    setSending({ status: 'sending' });
    try {
      const result = await submit(token, {
        clientSubmissionId: draft.clientSubmissionId,
        kind: 'questionnaire',
        payload: toPayload(draft),
      });
      if (key) clearDraft(window.localStorage, key);
      setSending({ status: 'done', at: result.submittedAt });
    } catch (error) {
      setSending({ status: 'failed', failure: error instanceof ParentApiError ? error.failure : 'rejected' });
    }
  }, [draft, key, token]);

  // *Odeslat, až bude signál*: the queued submit goes out when the browser is back online.
  useEffect(() => {
    if (sending.status !== 'queued') return;
    const retry = () => void send();
    window.addEventListener('online', retry, { once: true });
    return () => window.removeEventListener('online', retry);
  }, [sending.status, send]);

  function next(event: FormEvent) {
    event.preventDefault();
    const stepErrors = validateStep(step, draft);
    if (step < STEPS.length - 1 && Object.keys(stepErrors).length > 0) {
      setAttempted((set) => new Set(set).add(step));
      requestAnimationFrame(() => summary.current?.focus());
      return;
    }
    if (step < STEPS.length - 1) {
      goTo(step + 1);
      return;
    }
    const invalid = firstInvalidStep(draft);
    if (invalid !== null) {
      setAttempted((set) => new Set(set).add(invalid));
      goTo(invalid);
      return;
    }
    void send();
  }

  if (sending.status === 'done') {
    return (
      <section className="flex flex-col gap-4" aria-live="polite">
        <h1 ref={heading} tabIndex={-1} className="text-title-1 text-fg">
          Hotovo, dotazník dorazil zdravotníkovi.
        </h1>
        <p className="text-body text-fg-secondary">Odesláno {dateTimeOf(sending.at)}.</p>
        <p className="text-body text-fg">Pokud se něco změní, otevřete tento odkaz znovu a pošlete změnu.</p>
      </section>
    );
  }

  const last = step === STEPS.length - 1;
  const uploading = draft.documents.some((doc) => doc.status === 'compressing' || doc.status === 'uploading');
  const primaryLabel = !last
    ? 'Pokračovat'
    : sending.status === 'sending'
      ? 'Odesílám'
      : !online || sending.status === 'queued'
        ? 'Odeslat, až bude signál'
        : 'Odeslat';

  return (
    <form noValidate onSubmit={next} className="flex flex-col gap-5">
      <div className="flex flex-col gap-2">
        <ol className="grid grid-cols-5 gap-1" aria-hidden>
          {STEPS.map((name, index) => (
            <li key={name} className={`h-1 rounded-full ${index <= step ? 'bg-accent' : 'bg-border'}`} />
          ))}
        </ol>
        <div className="flex flex-wrap items-baseline justify-between gap-2 text-footnote text-fg-secondary">
          <span>
            Krok {step + 1} z {STEPS.length} · {STEPS[step]}
          </span>
          <span aria-live="polite" className="inline-flex items-center gap-1">
            {savedAt ? (
              <>
                <Icon name="check" />
                Uloženo v telefonu {timeOf(savedAt)}
              </>
            ) : null}
          </span>
        </div>
      </div>

      <h1 ref={heading} tabIndex={-1} className="text-title-1 text-fg">
        {HEADINGS(firstName)[step]}
      </h1>

      {resumedStep !== null && step === resumedStep ? (
        <Callout tone="info" role="status">
          Pokračujete tam, kde jste skončili (krok {resumedStep + 1}).
        </Callout>
      ) : null}
      {step === 0 && resumedStep === null && context.submitted.questionnaire === null ? (
        <p className="text-body text-fg">
          Dobrý den, tento formulář je pro dítě {firstName} na tábor {context.camp.name} (
          {campRange(context.camp.startsOn, context.camp.endsOn)}). Zabere asi 5 minut. Odpovědi se průběžně
          ukládají v tomto telefonu.
        </p>
      ) : null}
      {step === 0 && context.submitted.questionnaire !== null ? (
        <Callout tone="info">
          Dotazník jste poslali {dateTimeOf(context.submitted.questionnaire)}. Nový nahradí ten předchozí.
        </Callout>
      ) : null}

      <ErrorSummary errors={errors} ref={summary} />

      {step === 0 ? (
        <>
          <TextField
            id="guardian-name"
            label="Vaše jméno a příjmení"
            autoComplete="name"
            enterKeyHint="next"
            value={draft.guardianName}
            error={errors['guardian-name']}
            onChange={(event) => update({ guardianName: event.target.value })}
          />
          <TextField
            id="phone"
            label="Telefon"
            type="tel"
            inputMode="tel"
            autoComplete="tel"
            enterKeyHint="next"
            helper="Zavoláme jen, když to bude potřeba."
            value={draft.phone}
            error={errors['phone']}
            onChange={(event) => update({ phone: event.target.value })}
          />
        </>
      ) : null}

      {step === 1 ? (
        <>
          <TextArea
            id="allergies"
            label="Alergie"
            helper="Na léky, jídlo, hmyz… Nic? Nechte prázdné."
            maxLength={1000}
            value={draft.allergies}
            onChange={(event) => update({ allergies: event.target.value })}
          />
          <TextArea
            id="conditions"
            label="Dlouhodobé nemoci a omezení"
            maxLength={1000}
            value={draft.conditions}
            onChange={(event) => update({ conditions: event.target.value })}
          />
          <div className="flex flex-col gap-1.5">
            <label htmlFor="insurer" className="text-body font-semibold text-fg">
              Zdravotní pojišťovna
            </label>
            <select
              id="insurer"
              value={draft.insurerCode}
              aria-invalid={errors['insurer'] ? true : undefined}
              aria-describedby={errors['insurer'] ? 'insurer-error' : undefined}
              onChange={(event) =>
                update({
                  insurerCode: INSURER_OPTIONS.find((o) => o.code === event.target.value)?.code ?? '',
                })
              }
              className={`min-h-14 rounded-md bg-raised px-3 text-body text-fg ${fieldBorder(Boolean(errors['insurer']))}`}
            >
              <option value="">Vyberte…</option>
              {INSURER_OPTIONS.map((option) => (
                <option key={option.code} value={option.code}>
                  {option.label}
                </option>
              ))}
            </select>
            {errors['insurer'] ? <FieldError id="insurer-error">{errors['insurer']}</FieldError> : null}
          </div>
        </>
      ) : null}

      {step === 2 ? (
        <MedicinesStep draft={draft} firstName={firstName} errors={errors} update={update} />
      ) : null}

      {step === 3 ? (
        <div className="flex flex-col gap-3">
          <p className="text-body text-fg-secondary">
            Vyfoťte posudek od lékaře. Fotka se před odesláním zmenší; zdravotník ji uvidí jen v aplikaci.
          </p>
          <label
            htmlFor="document"
            className="flex min-h-24 cursor-pointer items-center justify-center rounded-md border-(length:--zd-border-control) border-dashed border-border-strong bg-raised px-4 text-center text-body font-semibold text-accent-fg"
          >
            Vyfotit nebo vybrat posudek
          </label>
          <input
            id="document"
            type="file"
            accept="image/*,application/pdf"
            capture="environment"
            className="sr-only"
            onChange={(event) => {
              const file = event.target.files?.[0];
              event.target.value = '';
              if (file) void addFile(file);
            }}
          />
          {uploadError ? (
            <p role="alert" className="text-footnote font-semibold text-danger-fg">
              {uploadError}
            </p>
          ) : null}
          <ul className="flex flex-col gap-2" aria-live="polite">
            {draft.documents.map((doc) => (
              <li
                key={doc.id}
                className="flex min-h-12 items-center justify-between gap-3 rounded-md bg-subtle py-1 pl-3"
              >
                <span className="flex min-w-0 flex-col">
                  <span className="truncate text-body text-fg">{doc.name}</span>
                  <span
                    className={`inline-flex items-center gap-1 text-footnote ${doc.status === 'failed' ? 'font-semibold text-danger-fg' : 'text-fg-secondary'}`}
                  >
                    {doc.status === 'stored' ? <Icon name="check" /> : null}
                    {doc.status === 'failed' ? <Icon name="circle-alert" /> : null}
                    {documentStatus(doc.status)}
                  </span>
                </span>
                {doc.status === 'failed' ? (
                  held.has(doc.id) ? (
                    <Button
                      variant="ghost"
                      size="md"
                      className="shrink-0 whitespace-nowrap"
                      onClick={() => retry(doc.id)}
                    >
                      Zkusit znovu
                    </Button>
                  ) : (
                    <Button
                      variant="ghost"
                      size="md"
                      className="shrink-0 whitespace-nowrap"
                      onClick={() => removeDocument(doc.id)}
                      aria-label={`Odebrat ${doc.name}`}
                    >
                      Odebrat
                    </Button>
                  )
                ) : null}
              </li>
            ))}
          </ul>
        </div>
      ) : null}

      {step === 4 ? <Review draft={draft} goTo={goTo} uploading={uploading} /> : null}

      {sending.status === 'failed' ? (
        <Callout tone="danger" role="alert">
          {FAILURE_COPY[sending.failure]}
        </Callout>
      ) : null}

      <div className="fixed inset-x-0 bottom-0 border-t border-border-subtle bg-raised pb-[env(safe-area-inset-bottom)] short:static short:border-0 short:bg-transparent short:pb-0 sm:static sm:border-0 sm:bg-transparent sm:pb-0">
        <div className="mx-auto flex max-w-form gap-3 px-5 py-3 short:px-0 sm:px-0">
          {step > 0 ? (
            <Button
              variant="secondary"
              size="lg"
              className="w-14 shrink-0"
              aria-label={`Zpět na krok ${step}`}
              onClick={() => window.history.back()}
            >
              <Icon name="arrow-left" size={24} />
            </Button>
          ) : null}
          <Button
            type="submit"
            size="lg"
            className="flex-1 sm:flex-none"
            busy={sending.status === 'sending'}
            disabled={last && uploading}
          >
            {sending.status === 'failed' && last ? 'Zkusit znovu' : primaryLabel}
          </Button>
        </div>
      </div>
    </form>
  );
}

function Review({
  draft,
  goTo,
  uploading,
}: {
  draft: QuestionnaireDraft;
  goTo: (step: number) => void;
  uploading: boolean;
}) {
  const rows: { step: number; title: string; lines: string[] }[] = [
    { step: 0, title: 'Kontakt', lines: [draft.guardianName, draft.phone] },
    {
      step: 1,
      title: 'Zdraví',
      lines: [
        `Alergie: ${draft.allergies.trim() || 'žádné'}`,
        `Nemoci: ${draft.conditions.trim() || 'žádné'}`,
        `Pojišťovna: ${draft.insurerCode ? `${draft.insurerCode} · ${INSURERS[draft.insurerCode]}` : '—'}`,
      ],
    },
    {
      step: 2,
      title: 'Léky',
      lines: draft.noMedicines
        ? ['Nebere žádné léky']
        : draft.medicines.map(
            (m) =>
              `${m.name}${m.dose ? `, ${m.dose}` : ''} — ${m.asNeeded ? 'jen když je potřeba' : m.times.join(', ')}`,
          ),
    },
    {
      step: 3,
      title: 'Dokumenty',
      lines:
        draft.documents.length === 0
          ? ['Žádný dokument']
          : draft.documents.map((d) => `${d.name} · ${reviewStatus(d.status)}`),
    },
  ];
  const notUploaded = draft.documents.some((doc) => doc.status === 'failed');
  return (
    <div className="flex flex-col gap-3">
      {uploading ? (
        <Callout tone="info" role="status">
          Dokument se ještě nahrává — odeslat můžete, až doběhne.
        </Callout>
      ) : null}
      {notUploaded ? (
        <Callout tone="info">
          Posudek se nenahrál. Odeslat můžete i bez něj, nebo ho zkuste nahrát znovu.
        </Callout>
      ) : null}
      {rows.map((row) => (
        <section key={row.title} className="rounded-md border border-border-subtle bg-raised p-4">
          <div className="flex items-center justify-between">
            <h2 className="text-title-3 text-fg">{row.title}</h2>
            <Button
              variant="ghost"
              size="sm"
              className="-mr-4"
              onClick={() => goTo(row.step)}
              aria-label={`Změnit: ${row.title}`}
            >
              Změnit
            </Button>
          </div>
          <ul className="mt-1 text-body text-fg-secondary">
            {row.lines.map((line, index) => (
              <li key={index}>{line}</li>
            ))}
          </ul>
        </section>
      ))}
    </div>
  );
}
