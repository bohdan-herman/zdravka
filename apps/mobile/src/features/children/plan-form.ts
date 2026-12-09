import { PlanInput, TimeOfDay, type MedicationRoute, type PlanDto } from '@zdravka/contracts';

export type PlanForm = {
  drugName: string;
  doseText: string;
  route: MedicationRoute;
  asNeeded: boolean;
  scheduleTimes: string[];
  startsOn: string;
  /** Empty = until the end of the camp (stored as null). */
  endsOn: string;
  instructions: string;
};

export type PlanFormErrors = Partial<Record<keyof PlanForm, string>>;

export const ROUTE_OPTIONS: readonly { value: MedicationRoute; label: string }[] = [
  { value: 'oral', label: 'Ústy' },
  { value: 'inhaled', label: 'Inhalačně' },
  { value: 'topical', label: 'Na kůži' },
  { value: 'nasal', label: 'Do nosu' },
  { value: 'eye_ear', label: 'Do oka / ucha' },
  { value: 'injection', label: 'Injekčně' },
  { value: 'other', label: 'Jinak' },
];

export function routeLabel(route: string): string {
  return ROUTE_OPTIONS.find((option) => option.value === route)?.label ?? route;
}

export function emptyPlanForm(startsOn: string): PlanForm {
  return {
    drugName: '',
    doseText: '',
    route: 'oral',
    asNeeded: false,
    scheduleTimes: [],
    startsOn,
    endsOn: '',
    instructions: '',
  };
}

export function planToForm(plan: PlanDto): PlanForm {
  return {
    drugName: plan.drugName,
    doseText: plan.doseText,
    route: plan.route,
    asNeeded: plan.asNeeded,
    scheduleTimes: [...plan.scheduleTimes],
    startsOn: plan.startsOn,
    endsOn: plan.endsOn ?? '',
    instructions: plan.instructions ?? '',
  };
}

/** Adds a time chip, kept sorted and unique; returns null for a malformed time. */
export function addTime(times: readonly string[], time: string): string[] | null {
  if (!TimeOfDay.safeParse(time).success) return null;
  return [...new Set([...times, time])].sort();
}

/** Builds the contract input, or Czech field errors (A9). Dates must lie within the camp. */
export function planFromForm(
  form: PlanForm,
  ids: { id: string; campId: string; childId: string },
  camp: { startsOn: string; endsOn: string },
  discontinuedAt: string | null = null,
): { ok: true; plan: PlanInput } | { ok: false; errors: PlanFormErrors } {
  const errors: PlanFormErrors = {};
  const endsOn = form.endsOn === '' ? null : form.endsOn;
  if (form.startsOn < camp.startsOn || form.startsOn > camp.endsOn) {
    errors.startsOn = 'Začátek musí být v termínu tábora.';
  }
  if (endsOn !== null && endsOn > camp.endsOn) errors.endsOn = 'Konec musí být v termínu tábora.';

  const parsed = PlanInput.safeParse({
    ...ids,
    drugName: form.drugName,
    doseText: form.doseText,
    route: form.route,
    // A plan taken only when needed has no times (its doses are logged as PRN).
    scheduleTimes: form.asNeeded ? [] : form.scheduleTimes,
    asNeeded: form.asNeeded,
    startsOn: form.startsOn,
    endsOn,
    instructions: form.instructions.trim() === '' ? null : form.instructions.trim(),
    discontinuedAt,
  });
  if (!parsed.success) {
    for (const issue of parsed.error.issues) {
      switch (issue.path[0]) {
        case 'drugName':
          errors.drugName = 'Napište název léku.';
          break;
        case 'doseText':
          errors.doseText = 'Napište dávku, jak ji předepsal lékař.';
          break;
        case 'scheduleTimes':
          errors.scheduleTimes = 'Přidejte aspoň jeden čas, nebo zvolte Jen podle potřeby.';
          break;
        case 'endsOn':
          errors.endsOn = 'Konec nemůže být dřív než začátek.';
          break;
        case 'instructions':
          errors.instructions = 'Pokyny jsou příliš dlouhé.';
          break;
      }
    }
  }
  if (Object.keys(errors).length > 0 || !parsed.success) return { ok: false, errors };
  return { ok: true, plan: parsed.data };
}
