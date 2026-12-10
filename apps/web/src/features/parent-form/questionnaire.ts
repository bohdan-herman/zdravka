import {
  GuardianPhone,
  INSURERS,
  QuestionnairePayload,
  TimeOfDay,
  type InsurerCode,
  type ParentMedicine,
} from '@zdravka/contracts';
import { newId } from './ids.ts';

/** B1 steps, one topic per page. */
export const STEPS = ['Kontakt', 'Zdraví', 'Léky', 'Dokumenty', 'Kontrola'] as const;
export const MAX_MEDICINES = 10;
export const MAX_TIMES = 6;
export const DOSE_MAX = 100;
export const DOSE_COUNTER_FROM = 80;

export type MedicineDraft = { key: string; name: string; dose: string; times: string[]; asNeeded: boolean };
export type UploadDraft = {
  id: string;
  name: string;
  status: 'compressing' | 'uploading' | 'stored' | 'failed';
};

export type QuestionnaireDraft = {
  /** Generated once per draft, so a resend after a dropped connection is the same submission. */
  clientSubmissionId: string;
  guardianName: string;
  phone: string;
  insurerCode: InsurerCode | '';
  allergies: string;
  conditions: string;
  noMedicines: boolean;
  medicines: MedicineDraft[];
  documents: UploadDraft[];
};

export const emptyMedicine = (key: string): MedicineDraft => ({
  key,
  name: '',
  dose: '',
  times: [],
  asNeeded: false,
});

export const emptyQuestionnaire = (clientSubmissionId: string = newId()): QuestionnaireDraft => ({
  clientSubmissionId,
  guardianName: '',
  phone: '',
  insurerCode: '',
  allergies: '',
  conditions: '',
  noMedicines: false,
  medicines: [],
  documents: [],
});

export const INSURER_OPTIONS = Object.entries(INSURERS).map(([code, name]) => ({
  code: code as InsurerCode,
  label: `${code} · ${name}`,
}));

/** Field id → the message that says how to fix it (03 § Text field copy rule). */
export type FieldErrors = Record<string, string>;

const digits = (phone: string) => phone.replace(/\D/g, '');

/**
 * The phone as typed, with runs of spaces collapsed; digits only when even
 * that is longer than the contract allows (*7 7 7 1 2 3 4 5 6*). The form
 * checks the digits, so every number it accepts reaches the API (QA-WEB-2).
 */
export function phoneForPayload(phone: string): string {
  const typed = phone.trim().replace(/\s+/g, ' ');
  if (GuardianPhone.safeParse(typed).success) return typed;
  return `${typed.startsWith('+') ? '+' : ''}${digits(typed)}`;
}

export function validateStep(step: number, draft: QuestionnaireDraft): FieldErrors {
  const errors: FieldErrors = {};
  if (step === 0) {
    if (draft.guardianName.trim().length < 2) errors['guardian-name'] = 'Napište své jméno a příjmení.';
    const count = digits(draft.phone).length;
    if (count < 9 || count > 12 || !/^\+?[0-9 ]+$/.test(draft.phone.trim())) {
      errors['phone'] = 'Číslo má mít 9 číslic, např. 777 123 456.';
    }
  }
  if (step === 1 && draft.insurerCode === '') errors['insurer'] = 'Vyberte zdravotní pojišťovnu dítěte.';
  if (step === 2 && !draft.noMedicines) {
    if (draft.medicines.length === 0) {
      errors['medicines'] = 'Přidejte lék, nebo zaškrtněte, že dítě žádné léky nebere.';
    }
    draft.medicines.forEach((medicine, index) => {
      if (medicine.name.trim() === '')
        errors[`medicine-${medicine.key}-name`] = `Napište název léku ${index + 1}.`;
      if (medicine.dose.length > DOSE_MAX) {
        errors[`medicine-${medicine.key}-dose`] = `Dávka může mít nejvýš ${DOSE_MAX} znaků.`;
      }
      if (!medicine.asNeeded && medicine.times.length === 0) {
        errors[`medicine-${medicine.key}-times`] =
          'Přidejte čas podání, nebo zaškrtněte „Jen když je potřeba“.';
      }
      if (medicine.times.some((time) => !TimeOfDay.safeParse(time).success)) {
        errors[`medicine-${medicine.key}-times`] = 'Čas pište jako 19:30.';
      }
    });
  }
  if (
    step === 3 &&
    draft.documents.some((doc) => doc.status === 'compressing' || doc.status === 'uploading')
  ) {
    errors['documents'] = 'Dokument se ještě nahrává — odeslat můžete, až doběhne.';
  }
  return errors;
}

/** The first step with an error, or null when the whole form is valid. */
export function firstInvalidStep(draft: QuestionnaireDraft): number | null {
  for (let step = 0; step < STEPS.length; step += 1) {
    if (Object.keys(validateStep(step, draft)).length > 0) return step;
  }
  return null;
}

function toMedicine(medicine: MedicineDraft): ParentMedicine {
  return {
    name: medicine.name.trim(),
    dose: medicine.dose.trim(),
    times: medicine.asNeeded ? [] : [...new Set(medicine.times)].sort(),
    asNeeded: medicine.asNeeded,
  };
}

/** The wire payload; the same contract the API validates. */
export function toPayload(draft: QuestionnaireDraft): QuestionnairePayload {
  return QuestionnairePayload.parse({
    schemaVersion: 1,
    guardian: { name: draft.guardianName.trim(), phone: phoneForPayload(draft.phone) },
    insurerCode: draft.insurerCode,
    allergies: draft.allergies.trim(),
    conditions: draft.conditions.trim(),
    medicines: draft.noMedicines ? [] : draft.medicines.map(toMedicine),
    documentIds: draft.documents.filter((doc) => doc.status === 'stored').map((doc) => doc.id),
  });
}

/** Restored drafts come from `localStorage`: only the shape is trusted, never more. */
export function isQuestionnaireDraft(value: unknown): value is QuestionnaireDraft {
  if (typeof value !== 'object' || value === null) return false;
  const draft = value as Partial<Record<keyof QuestionnaireDraft, unknown>>;
  return (
    typeof draft.clientSubmissionId === 'string' &&
    typeof draft.guardianName === 'string' &&
    typeof draft.phone === 'string' &&
    typeof draft.insurerCode === 'string' &&
    typeof draft.allergies === 'string' &&
    typeof draft.conditions === 'string' &&
    typeof draft.noMedicines === 'boolean' &&
    Array.isArray(draft.medicines) &&
    Array.isArray(draft.documents)
  );
}
