import { ChildInput, INSURERS, type ChildDto, type InsurerCode } from '@zdravka/contracts';

/** The child editor's fields as typed (A9): the birth date is three numeric fields. */
export type ChildForm = {
  firstName: string;
  lastName: string;
  birthDay: string;
  birthMonth: string;
  birthYear: string;
  groupName: string;
  allergies: string;
  chronicConditions: string;
  notes: string;
  guardianName: string;
  guardianPhone: string;
  insurerCode: InsurerCode | 'none';
};

export type ChildFormErrors = Partial<Record<keyof ChildForm | 'birthDate', string>>;

export const INSURER_OPTIONS = [
  { value: 'none' as const, label: 'Neuvedena' },
  ...Object.entries(INSURERS).map(([code, name]) => ({
    value: code as InsurerCode,
    label: `${code} · ${name}`,
  })),
];

export const EMPTY_CHILD_FORM: ChildForm = {
  firstName: '',
  lastName: '',
  birthDay: '',
  birthMonth: '',
  birthYear: '',
  groupName: '',
  allergies: '',
  chronicConditions: '',
  notes: '',
  guardianName: '',
  guardianPhone: '',
  insurerCode: 'none',
};

export function childToForm(child: ChildDto): ChildForm {
  const [year = '', month = '', day = ''] = child.birthDate.split('-');
  return {
    firstName: child.firstName,
    lastName: child.lastName,
    birthDay: String(Number(day)),
    birthMonth: String(Number(month)),
    birthYear: year,
    groupName: child.groupName ?? '',
    allergies: child.allergies,
    chronicConditions: child.chronicConditions,
    notes: child.notes,
    guardianName: child.guardianName ?? '',
    guardianPhone: child.guardianPhone ?? '',
    insurerCode: child.insurerCode ?? 'none',
  };
}

/** `YYYY-MM-DD` if the three fields form a real calendar date, else null. */
export function birthDateOf(form: Pick<ChildForm, 'birthDay' | 'birthMonth' | 'birthYear'>): string | null {
  const [d, m, y] = [form.birthDay, form.birthMonth, form.birthYear].map((part) => part.trim());
  if (!/^\d{1,2}$/.test(d ?? '') || !/^\d{1,2}$/.test(m ?? '') || !/^\d{4}$/.test(y ?? '')) return null;
  const iso = `${y}-${(m ?? '').padStart(2, '0')}-${(d ?? '').padStart(2, '0')}`;
  const date = new Date(`${iso}T00:00:00Z`);
  return !Number.isNaN(date.getTime()) && date.toISOString().startsWith(iso) ? iso : null;
}

const blankToNull = (value: string) => (value.trim() === '' ? null : value.trim());

/**
 * Builds the contract input, or Czech field errors. The same zod schema the
 * server uses decides; the messages only translate its verdict.
 */
export function childFromForm(
  form: ChildForm,
  ids: { id: string; campId: string },
  today: string,
  departedAt: string | null = null,
): { ok: true; child: ChildInput } | { ok: false; errors: ChildFormErrors } {
  const errors: ChildFormErrors = {};
  const birthDate = birthDateOf(form);
  if (birthDate === null) errors.birthDate = 'Zadejte platné datum narození (den, měsíc, rok).';
  else if (birthDate > today) errors.birthDate = 'Datum narození nemůže být v budoucnosti.';

  const parsed = ChildInput.safeParse({
    ...ids,
    firstName: form.firstName,
    lastName: form.lastName,
    birthDate: birthDate ?? '0000-00-00',
    groupName: blankToNull(form.groupName),
    guardianName: blankToNull(form.guardianName),
    guardianPhone: blankToNull(form.guardianPhone),
    insurerCode: form.insurerCode === 'none' ? null : form.insurerCode,
    allergies: form.allergies.trim(),
    chronicConditions: form.chronicConditions.trim(),
    notes: form.notes.trim(),
    departedAt,
  });
  if (!parsed.success) {
    for (const issue of parsed.error.issues) {
      switch (issue.path[0]) {
        case 'firstName':
          errors.firstName = 'Napište jméno.';
          break;
        case 'lastName':
          errors.lastName = 'Napište příjmení.';
          break;
        case 'groupName':
          errors.groupName = 'Oddíl může mít nejvýš 40 znaků.';
          break;
        case 'guardianName':
          errors.guardianName = 'Napište celé jméno zástupce.';
          break;
        case 'guardianPhone':
          errors.guardianPhone = 'Telefon zapište číslicemi, např. +420 777 123 456.';
          break;
        case 'allergies':
          errors.allergies = 'Text je příliš dlouhý.';
          break;
        case 'chronicConditions':
          errors.chronicConditions = 'Text je příliš dlouhý.';
          break;
        case 'notes':
          errors.notes = 'Text je příliš dlouhý.';
          break;
      }
    }
  }
  if (Object.keys(errors).length > 0 || !parsed.success) return { ok: false, errors };
  return { ok: true, child: parsed.data };
}
