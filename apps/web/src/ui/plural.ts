/** Czech plural forms for whole numbers (03 § Date/number): 1 · 2–4 · 0 and 5+. */
export type PluralForms = { one: string; few: string; other: string };

const rules = new Intl.PluralRules('cs');

export function plural(count: number, forms: PluralForms): string {
  const category = rules.select(count);
  return category === 'one' ? forms.one : category === 'few' ? forms.few : forms.other;
}

/** `5 údajů`, `2 údaje`, `1 údaj` — the number joined with a no-break space. */
export const countOf = (count: number, forms: PluralForms) => `${count}\u00a0${plural(count, forms)}`;
