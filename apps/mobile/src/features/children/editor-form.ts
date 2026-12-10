/** Shared rules of the long editors (child, plan, create camp): 03 § Text field, 04 § A9. */

/** The first field in screen order that has an error, so focus can move to it. */
export function firstInvalid<K extends string>(
  order: readonly K[],
  errors: Partial<Record<string, string | undefined>>,
): K | null {
  return order.find((key) => Boolean(errors[key])) ?? null;
}

/** One announcement for a blocked save: every error, in screen order. */
export function blockedAnnouncement<K extends string>(
  order: readonly K[],
  errors: Partial<Record<string, string | undefined>>,
): string {
  const ordered = order.map((key) => errors[key]).filter((text): text is string => Boolean(text));
  const rest = Object.entries(errors)
    .filter(([key, text]) => text && !order.includes(key as K))
    .map(([, text]) => text as string);
  return ['Nejde uložit.', ...ordered, ...rest].join(' ');
}

/** Keys a parent's answers changed; each shows *od rodiče* until the medic edits it. */
export function prefilledKeys<T extends object>(base: T, prefilled: T): Set<keyof T> {
  const keys = new Set<keyof T>();
  for (const key of Object.keys(prefilled) as (keyof T)[]) {
    if (JSON.stringify(base[key]) !== JSON.stringify(prefilled[key])) keys.add(key);
  }
  return keys;
}

export type PrefillSource = { submitter: string; submittedAt: string };

const NBSP = ' ';

/** *Údaje z dotazníku (Petra Nováková, 10. 7.). Zkontrolujte je.* — the date in the camp's zone. */
export function prefillCalloutTitle(source: PrefillSource, timeZone: string): string {
  const parts = new Intl.DateTimeFormat('cs-CZ', {
    timeZone,
    day: 'numeric',
    month: 'numeric',
  }).formatToParts(new Date(source.submittedAt));
  const day = parts.find((part) => part.type === 'day')?.value ?? '';
  const month = parts.find((part) => part.type === 'month')?.value ?? '';
  return `Údaje z dotazníku (${source.submitter}, ${day}.${NBSP}${month}.). Zkontrolujte je.`;
}

/** The helper on a prefilled field (in info text). */
export const FROM_PARENT = 'od rodiče';
