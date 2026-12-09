import { addDays } from './rounds/zoned.ts';

/**
 * The infection-free declaration (Act 258/2000 Sb. § 9): signed on the day of
 * departure or the day before. Dates are camp-local calendar dates.
 */
export type DeclarationDateError = 'too_early' | 'too_late';

export function declarationDateError(date: string, campStartsOn: string): DeclarationDateError | null {
  if (date < addDays(campStartsOn, -1)) return 'too_early';
  if (date > campStartsOn) return 'too_late';
  return null;
}

/** The date the form suggests: today when it is allowed, otherwise the day before departure. */
export function suggestedDeclarationDate(today: string, campStartsOn: string): string {
  return declarationDateError(today, campStartsOn) === null ? today : addDays(campStartsOn, -1);
}

/** Whether a parent may sign today: from the day before departure until the first day. */
export function declarationOpen(today: string, campStartsOn: string): boolean {
  return declarationDateError(today, campStartsOn) === null;
}

export type DeclarationStatus = 'valid' | 'missing' | 'too_early';

type Declaration = {
  childId: string;
  declarationDate: string | null;
  submittedAt: string;
  dismissed: boolean;
};

/**
 * *Tabule odjezdu* (M5.5b): each child's status from its latest declaration
 * that the medic did not dismiss. Missing first, then too early, then valid.
 */
export function departureBoard<C extends { id: string }>(
  children: readonly C[],
  declarations: readonly Declaration[],
  campStartsOn: string,
): { child: C; status: DeclarationStatus; declarationDate: string | null }[] {
  const latest = new Map<string, Declaration>();
  for (const d of declarations) {
    if (d.dismissed || d.declarationDate === null) continue;
    const current = latest.get(d.childId);
    if (!current || d.submittedAt > current.submittedAt) latest.set(d.childId, d);
  }
  const order: Record<DeclarationStatus, number> = { missing: 0, too_early: 1, valid: 2 };
  return children
    .map((child) => {
      const declaration = latest.get(child.id);
      const date = declaration?.declarationDate ?? null;
      const status: DeclarationStatus =
        date === null ? 'missing' : declarationDateError(date, campStartsOn) === null ? 'valid' : 'too_early';
      return { child, status, declarationDate: date };
    })
    .sort((a, b) => order[a.status] - order[b.status]);
}
