import { CreateCampRequest, UpdateProfileRequest } from '@zdravka/contracts';

export type CampForm = {
  displayName: string;
  name: string;
  startsOn: string;
  endsOn: string;
  timezone: string;
};

export type CampFormErrors = Partial<Record<keyof CampForm, string>>;

/** Time zones offered when creating a camp; Prague is the default (US-01). */
export const TIME_ZONES = [
  { value: 'Europe/Prague', label: 'Praha' },
  { value: 'Europe/Bratislava', label: 'Bratislava' },
  { value: 'Europe/Vienna', label: 'Vídeň' },
  { value: 'Europe/Berlin', label: 'Berlín' },
  { value: 'Europe/Warsaw', label: 'Varšava' },
] as const;

/** Field errors in Czech, checked with the same contracts the server uses. */
export function validateCampForm(form: CampForm, id: string): CampFormErrors {
  const errors: CampFormErrors = {};
  if (!UpdateProfileRequest.safeParse({ displayName: form.displayName }).success) {
    errors.displayName = 'Napište své jméno, jak ho uvidí tým.';
  }
  const camp = CreateCampRequest.safeParse({ id, ...form });
  if (!camp.success) {
    for (const issue of camp.error.issues) {
      const field = issue.path[0];
      if (field === 'name') errors.name = 'Napište název tábora (aspoň 2 znaky).';
      if (field === 'endsOn') {
        errors.endsOn =
          form.endsOn < form.startsOn
            ? 'Tábor nemůže skončit dřív, než začne.'
            : 'Tábor může trvat nejvýš 60 dní.';
      }
    }
  }
  return errors;
}
