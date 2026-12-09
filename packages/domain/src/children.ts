/** Child list helpers shared by the app and the report (US-03). */

const collator = new Intl.Collator('cs', { sensitivity: 'base' });

/** Czech alphabetical order (*Č* after *C*, *Ch* after *H*). */
export function compareCzech(a: string, b: string): number {
  return collator.compare(a, b);
}

/** Lower-case without diacritics: *Šimon* matches "simo". */
export function searchKey(text: string): string {
  return text.normalize('NFD').replace(/\p{M}/gu, '').toLocaleLowerCase('cs');
}

/**
 * Every word of the query is part of some field, so the full name the row
 * shows ("Tomáš Novák", "tomas novak") finds the child (QA-MOB-1), as does
 * a single part of a name or the group.
 */
export function matchesSearch(fields: readonly (string | null)[], query: string): boolean {
  const words = searchKey(query)
    .split(/\s+/u)
    .filter((word) => word !== '');
  const keys = fields.flatMap((field) => (field === null ? [] : [searchKey(field)]));
  return words.every((word) => keys.some((key) => key.includes(word)));
}

/** Full years on a calendar date (both `YYYY-MM-DD`). */
function dateParts(isoDate: string): [number, number, number] {
  const match = /^(\d{4})-(\d{2})-(\d{2})$/.exec(isoDate);
  if (!match) throw new RangeError(`not a date: ${isoDate}`);
  return [Number(match[1]), Number(match[2]), Number(match[3])];
}

export function ageOn(birthDate: string, date: string): number {
  const [by, bm, bd] = dateParts(birthDate);
  const [y, m, d] = dateParts(date);
  const age = y - by;
  return m < bm || (m === bm && d < bd) ? age - 1 : age;
}

/** A plan applies on `date` (camp-local) unless it was discontinued or is outside its dates. */
export function isPlanActiveOn(
  plan: { startsOn: string; endsOn: string | null; discontinuedAt: string | null },
  date: string,
): boolean {
  if (plan.discontinuedAt !== null) return false;
  return plan.startsOn <= date && (plan.endsOn === null || date <= plan.endsOn);
}
