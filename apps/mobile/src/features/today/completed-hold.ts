import type { RoundPhase } from '@zdravka/domain';

/** A round finished under the finger stays expanded this long, then collapses (04 § A1 Success). */
export const COMPLETED_HOLD_MS = 2_000;

type RoundLike = { round: { slotAt: string }; phase: RoundPhase };

export type CompletedHold = {
  /** Each round's phase at the last render, to see a round become done. */
  readonly phases: ReadonlyMap<string, RoundPhase>;
  /** Rounds that became done while on screen, with the phase they had, which decides where they stay. */
  readonly held: ReadonlyMap<string, RoundPhase>;
};

export const EMPTY_HOLD: CompletedHold = { phases: new Map(), held: new Map() };

/**
 * The next hold for the rounds now on screen (MJ-6, 04 § C *never remove the
 * row under the finger*). A round that turns done is held in place; one that
 * reopens (undo) leaves the hold and stays where it is; rounds already done
 * when the screen first sees them are not held. Returns the same object when
 * nothing changed, so it can drive a state update during render. The screen
 * releases each hold after {@link COMPLETED_HOLD_MS}.
 */
export function advanceHold(hold: CompletedHold, rounds: readonly RoundLike[]): CompletedHold {
  const held = new Map(hold.held);
  let changed = false;
  for (const { round, phase } of rounds) {
    const before = hold.phases.get(round.slotAt);
    if (phase === 'done' && before !== undefined && before !== 'done' && !held.has(round.slotAt)) {
      held.set(round.slotAt, before);
      changed = true;
    } else if (phase !== 'done' && held.delete(round.slotAt)) {
      changed = true;
    }
  }
  for (const slotAt of held.keys()) {
    if (!rounds.some((r) => r.round.slotAt === slotAt)) {
      held.delete(slotAt);
      changed = true;
    }
  }
  const phasesChanged =
    rounds.length !== hold.phases.size || rounds.some((r) => hold.phases.get(r.round.slotAt) !== r.phase);
  if (!changed && !phasesChanged) return hold;
  return { phases: new Map(rounds.map((r) => [r.round.slotAt, r.phase])), held };
}

/** The hold ended: the round collapses into the finished list. */
export function releaseHold(hold: CompletedHold, slotAt: string): CompletedHold {
  if (!hold.held.has(slotAt)) return hold;
  const held = new Map(hold.held);
  held.delete(slotAt);
  return { phases: hold.phases, held };
}

/** The phase a round is shown in: a held round stays where it was until released. */
export function shownPhase(hold: CompletedHold, round: RoundLike): RoundPhase {
  return hold.held.get(round.round.slotAt) ?? round.phase;
}
