import { describe, expect, it } from '@jest/globals';
import type { RoundPhase } from '@zdravka/domain';
import { advanceHold, EMPTY_HOLD, releaseHold, shownPhase } from './completed-hold';

const round = (slotAt: string, phase: RoundPhase) => ({ round: { slotAt }, phase });

describe('a round finished under the finger (04 § A1 Success, design MJ-6)', () => {
  it('does not hold rounds that were already done when first seen', () => {
    const hold = advanceHold(EMPTY_HOLD, [round('a', 'done')]);
    expect(hold.held.size).toBe(0);
    expect(shownPhase(hold, round('a', 'done'))).toBe('done');
  });

  it('holds a round that turns done in its old place until released', () => {
    const seen = advanceHold(EMPTY_HOLD, [round('a', 'current'), round('b', 'upcoming')]);
    const done = advanceHold(seen, [round('a', 'done'), round('b', 'upcoming')]);
    expect(shownPhase(done, round('a', 'done'))).toBe('current');
    expect(advanceHold(done, [round('a', 'done'), round('b', 'upcoming')])).toBe(done);
    const released = releaseHold(done, 'a');
    expect(shownPhase(released, round('a', 'done'))).toBe('done');
    expect(advanceHold(released, [round('a', 'done'), round('b', 'upcoming')])).toBe(released);
  });

  it('keeps an upcoming round that was finished early among the later rounds', () => {
    const seen = advanceHold(EMPTY_HOLD, [round('b', 'upcoming')]);
    const done = advanceHold(seen, [round('b', 'done')]);
    expect(shownPhase(done, round('b', 'done'))).toBe('upcoming');
  });

  it('lets an undo within the hold reopen the round in place', () => {
    const seen = advanceHold(EMPTY_HOLD, [round('a', 'overdue')]);
    const done = advanceHold(seen, [round('a', 'done')]);
    const undone = advanceHold(done, [round('a', 'overdue')]);
    expect(undone.held.size).toBe(0);
    expect(shownPhase(undone, round('a', 'overdue'))).toBe('overdue');
  });

  it('returns the same hold when nothing changed', () => {
    const seen = advanceHold(EMPTY_HOLD, [round('a', 'current')]);
    expect(advanceHold(seen, [round('a', 'current')])).toBe(seen);
    expect(releaseHold(seen, 'a')).toBe(seen);
  });
});
