export type ReviewOutcome = 'one_dose_given' | 'two_doses_given' | 'unclear';

export const REVIEW_OUTCOMES: readonly { value: ReviewOutcome; label: string }[] = [
  { value: 'one_dose_given', label: 'Podána jedna dávka' },
  { value: 'two_doses_given', label: 'Podány dvě dávky' },
  { value: 'unclear', label: 'Nejasné' },
];

/** A note is required unless one dose was given (A3). */
export function reviewNoteRequired(outcome: ReviewOutcome): boolean {
  return outcome !== 'one_dose_given';
}
