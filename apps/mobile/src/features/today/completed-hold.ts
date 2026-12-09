import type { RoundPhase } from '@zdravka/domain';

/** A round finished under the finger stays expanded this long, then collapses (04 § A1 Success). */
export const COMPLETED_HOLD_MS = 2_000;

type RoundLike = { round: { slotAt: string }; phase: RoundPhase };

export type CompletedHold = {
  /** Each round's phase at the last render, to see a round become done. */
  readonly phases: ReadonlyMap<string, RoundPhase>;
  /** Rounds that became done while on screen, with the phase they had, which decides where they stay. */
  readonly held: ReadonlyMap<string, RoundPhase>;
  /** Rounds whose hold just ended and that are collapsing now (design N-7). */
  readonly collapsing: ReadonlySet<string>;
};

export const EMPTY_HOLD: CompletedHold = { phases: new Map(), held: new Map(), collapsing: new Set() };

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
  return {
    phases: new Map(rounds.map((r) => [r.round.slotAt, r.phase])),
    held,
    collapsing: hold.collapsing,
  };
}

/** The hold ended: the round collapses into the finished list. */
export function releaseHold(hold: CompletedHold, slotAt: string): CompletedHold {
  if (!hold.held.has(slotAt)) return hold;
  const held = new Map(hold.held);
  held.delete(slotAt);
  return { phases: hold.phases, held, collapsing: new Set(hold.collapsing).add(slotAt) };
}

/** The collapse animation of a released round is over. */
export function settleCollapse(hold: CompletedHold, slotAt: string): CompletedHold {
  if (!hold.collapsing.has(slotAt)) return hold;
  const collapsing = new Set(hold.collapsing);
  collapsing.delete(slotAt);
  return { ...hold, collapsing };
}

/**
 * Whether the sections animate their height (03 § Round header, 02 § 7 rule
 * 4): only from a round's hold until its collapse is over, so a row that
 * grows after a swipe does not animate whole sections (design N-7). The
 * transition is already on when the hold ends, so the collapse itself animates.
 */
export function animatesLayout(hold: CompletedHold): boolean {
  return hold.held.size > 0 || hold.collapsing.size > 0;
}

/** The phase a round is shown in: a held round stays where it was until released. */
export function shownPhase(hold: CompletedHold, round: RoundLike): RoundPhase {
  return hold.held.get(round.round.slotAt) ?? round.phase;
}
