import { describe, expect, it } from '@jest/globals';
import { REVIEW_OUTCOMES, reviewNoteRequired } from './review';

describe('double-dose review (A3)', () => {
  it('requires a note unless one dose was given', () => {
    expect(REVIEW_OUTCOMES.map((o) => [o.value, reviewNoteRequired(o.value)])).toEqual([
      ['one_dose_given', false],
      ['two_doses_given', true],
      ['unclear', true],
    ]);
  });
});
