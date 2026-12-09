/** 04 § A8: the critical strip collapsed into one sticky line once it scrolls away (MJ-16). */

type StripPlan = { drugName: string; asNeeded: boolean; scheduleTimes: readonly string[] };

/** *arašídy · Zyrtec 19:30 · EpiPen při potřebě* — the allergy always first. */
export function criticalStripText(allergies: string | null, plans: readonly StripPlan[]): string {
  const allergy = allergies?.trim() ? allergies.trim() : 'bez alergií';
  const medicines = plans.map(
    (plan) => `${plan.drugName} ${plan.asNeeded ? 'při potřebě' : plan.scheduleTimes.join(', ')}`,
  );
  return [allergy, ...medicines].join(' · ');
}

/** The bar shows once the strip's bottom edge has scrolled under the header. */
export function stripStuck(scrollY: number, stripBottom: number): boolean {
  return stripBottom > 0 && scrollY > stripBottom;
}
