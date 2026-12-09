import { DiaryEntryInput, type BodyPoint, type DiaryEntryKind } from '@zdravka/contracts';
import { regionLabel } from '@zdravka/domain';

/** The kinds *Zapsat* offers (A4); follow-ups and double-dose reviews have their own sheets. */
export type ComposerKind = Extract<
  DiaryEntryKind,
  'injury' | 'illness' | 'tick' | 'prn_medication' | 'observation' | 'parent_contact'
>;

export const COMPOSER_KINDS: readonly { kind: ComposerKind; label: string }[] = [
  { kind: 'injury', label: 'Úraz' },
  { kind: 'illness', label: 'Nemoc' },
  { kind: 'tick', label: 'Klíště' },
  { kind: 'prn_medication', label: 'Lék podle potřeby' },
  { kind: 'observation', label: 'Poznámka' },
  { kind: 'parent_contact', label: 'Kontakt s rodičem' },
];

export const KIND_LABEL: Record<DiaryEntryKind, string> = {
  injury: 'Úraz',
  illness: 'Nemoc',
  tick: 'Klíště',
  prn_medication: 'Lék podle potřeby',
  follow_up: 'Kontrola klíštěte',
  dose_review: 'Možná dvojitá dávka',
  observation: 'Poznámka',
  parent_contact: 'Kontakt s rodičem',
};

export const CHANNEL_OPTIONS = [
  { value: 'phone' as const, label: 'Telefon' },
  { value: 'in_person' as const, label: 'Osobně' },
  { value: 'message' as const, label: 'Zpráva' },
];
export type Channel = (typeof CHANNEL_OPTIONS)[number]['value'];

export const SUMMARY_MAX = 140;
export const DETAILS_MAX = 4000;
/** The details counter appears from here (A4 edge). */
export const DETAILS_COUNTER_FROM = 3600;
/** A time more than this ahead of now asks *Opravdu?* (A4 edge). */
const FUTURE_TOLERANCE_MS = 60_000;

export type EntryForm = {
  kind: ComposerKind;
  childId: string;
  occurredAt: string;
  summary: string;
  details: string;
  parentVisible: boolean;
  treatment: string;
  temperature: string;
  contactName: string;
  channel: Channel;
  bodyPoint: BodyPoint | null;
  removedWhole: boolean;
  prnPlanId: string | null;
  prnDose: string;
};

export function emptyForm(kind: ComposerKind, childId: string, now: Date): EntryForm {
  return {
    kind,
    childId,
    occurredAt: now.toISOString(),
    summary: '',
    details: '',
    parentVisible: true,
    treatment: '',
    temperature: '',
    contactName: '',
    channel: 'phone',
    bodyPoint: null,
    removedWhole: true,
    prnPlanId: null,
    prnDose: '',
  };
}

/** `37,5` or `37.5` → 37.5; empty → null; anything else → `invalid`. */
export function parseTemperature(text: string): number | null | 'invalid' {
  const trimmed = text.trim();
  if (trimmed === '') return null;
  if (!/^\d{2}([.,]\d)?$/.test(trimmed)) return 'invalid';
  const value = Number(trimmed.replace(',', '.'));
  return value >= 34 && value <= 43 ? value : 'invalid';
}

export type FormErrors = Partial<Record<'summary' | 'details' | 'temperature' | 'bodyPoint' | 'prn', string>>;

/** The summary a kind writes itself (tick and PRN have no *Co se stalo* field). */
export function autoSummary(form: EntryForm, drugName: string | null): string | null {
  if (form.kind === 'tick') {
    return form.bodyPoint ? `Klíště · ${regionLabel(form.bodyPoint.region)}` : 'Klíště';
  }
  if (form.kind === 'prn_medication')
    return [drugName, form.prnDose.trim()].filter(Boolean).join(' ') || null;
  return null;
}

export function validateEntry(form: EntryForm, now: Date): { errors: FormErrors; warning: string | null } {
  const errors: FormErrors = {};
  const summarised = form.kind === 'tick' || form.kind === 'prn_medication';
  if (!summarised && form.summary.trim() === '') errors.summary = 'Napište, co se stalo.';
  if (form.summary.trim().length > SUMMARY_MAX) errors.summary = `Nejvýše ${SUMMARY_MAX} znaků.`;
  if (form.details.length > DETAILS_MAX) errors.details = `Nejvýše ${DETAILS_MAX} znaků.`;
  if (form.kind === 'illness' && parseTemperature(form.temperature) === 'invalid') {
    errors.temperature = 'Teplota mezi 34 a 43 °C, např. 37,5.';
  }
  if (form.kind === 'tick' && !form.bodyPoint) errors.bodyPoint = 'Ukažte na mapě, kde klíště bylo.';
  if (form.kind === 'prn_medication' && (!form.prnPlanId || form.prnDose.trim() === '')) {
    errors.prn = 'Vyberte lék a dávku.';
  }
  const future = Date.parse(form.occurredAt) > now.getTime() + FUTURE_TOLERANCE_MS;
  return { errors, warning: future ? 'Čas je v budoucnosti. Opravdu?' : null };
}

const orNull = (text: string) => (text.trim() === '' ? null : text.trim());

/** The validated contract entry for a form (throws only on a programming error). */
export function buildEntry(
  form: EntryForm,
  meta: {
    id: string;
    campId: string;
    recordedAt: string;
    supersedesId: string | null;
    drugName: string | null;
  },
): DiaryEntryInput {
  const base = {
    id: meta.id,
    campId: meta.campId,
    childId: form.childId,
    occurredAt: form.occurredAt,
    recordedAt: meta.recordedAt,
    summary: autoSummary(form, meta.drugName) ?? form.summary.trim(),
    details: orNull(form.details),
    supersedesId: meta.supersedesId,
    parentVisible: form.parentVisible,
  };
  const temperature = parseTemperature(form.temperature);
  switch (form.kind) {
    case 'injury':
      return DiaryEntryInput.parse({
        ...base,
        kind: 'injury',
        bodyPoint: form.bodyPoint,
        data: { treatment: orNull(form.treatment) },
      });
    case 'illness':
      return DiaryEntryInput.parse({
        ...base,
        kind: 'illness',
        data: { temperatureC: typeof temperature === 'number' ? temperature : null },
      });
    case 'tick':
      return DiaryEntryInput.parse({
        ...base,
        kind: 'tick',
        bodyPoint: form.bodyPoint,
        data: { removedWhole: form.removedWhole, removedAt: form.removedWhole ? form.occurredAt : null },
      });
    case 'prn_medication':
      return DiaryEntryInput.parse({
        ...base,
        kind: 'prn_medication',
        data: { planId: form.prnPlanId, dose: form.prnDose.trim() },
      });
    case 'observation':
      return DiaryEntryInput.parse({ ...base, kind: 'observation', data: {} });
    case 'parent_contact':
      return DiaryEntryInput.parse({
        ...base,
        kind: 'parent_contact',
        data: { contactName: orNull(form.contactName), channel: form.channel },
      });
  }
}

/** A stored entry → the composer, prefilled for a correction (US-11). */
export function formFromEntry(entry: DiaryEntryInput): EntryForm | null {
  if (entry.kind === 'follow_up' || entry.kind === 'dose_review') return null;
  const form = emptyForm(entry.kind, entry.childId, new Date(entry.occurredAt));
  const filled: EntryForm = {
    ...form,
    summary: entry.kind === 'tick' || entry.kind === 'prn_medication' ? '' : entry.summary,
    details: entry.details ?? '',
    parentVisible: entry.parentVisible,
  };
  switch (entry.kind) {
    case 'injury':
      return { ...filled, bodyPoint: entry.bodyPoint, treatment: entry.data.treatment ?? '' };
    case 'illness':
      return {
        ...filled,
        temperature:
          entry.data.temperatureC === null ? '' : String(entry.data.temperatureC).replace('.', ','),
      };
    case 'tick':
      return { ...filled, bodyPoint: entry.bodyPoint, removedWhole: entry.data.removedWhole };
    case 'prn_medication':
      return { ...filled, prnPlanId: entry.data.planId, prnDose: entry.data.dose };
    case 'parent_contact':
      return { ...filled, contactName: entry.data.contactName ?? '', channel: entry.data.channel };
    case 'observation':
      return filled;
  }
}

/** A route parameter → a composer kind (route params are untrusted input). */
export function parseComposerKind(value: unknown): ComposerKind | null {
  return COMPOSER_KINDS.find((option) => option.kind === value)?.kind ?? null;
}
