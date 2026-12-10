/** 04 § A8: the critical strip collapsed into a sticky bar once it scrolls away (MJ-16). */

type StripPlan = { drugName: string; asNeeded: boolean; scheduleTimes: readonly string[] };

/**
 * *arašídy* over *Zyrtec 19:30 · EpiPen při potřebě*: the allergy, never
 * truncated, and the medicines, which may be cut to one line (A8, design N-10).
 */
export function criticalStripParts(
  allergies: string | null,
  plans: readonly StripPlan[],
): { allergy: string; medicines: string | null } {
  const allergy = allergies?.trim() ? allergies.trim() : 'bez alergií';
  const medicines = plans.map(
    (plan) => `${plan.drugName} ${plan.asNeeded ? 'při potřebě' : plan.scheduleTimes.join(', ')}`,
  );
  return { allergy, medicines: medicines.length > 0 ? medicines.join(' · ') : null };
}

/** The bar shows once the strip's bottom edge has scrolled under the header. */
export function stripStuck(scrollY: number, stripBottom: number): boolean {
  return stripBottom > 0 && scrollY > stripBottom;
}
