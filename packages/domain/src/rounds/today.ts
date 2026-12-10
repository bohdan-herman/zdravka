import { slotKey, type Round } from './slots.ts';
import { isOutstanding, type SlotState } from './slot-state.ts';

/** A round is "now" from 30 min before its time; open doses 30 min after it make it overdue (A1). */
export const ROUND_LEAD_MS = 30 * 60_000;
export const OVERDUE_AFTER_MS = 30 * 60_000;

export type RoundPhase = 'current' | 'overdue' | 'upcoming' | 'done';

export type RoundProgress = {
  round: Round;
  phase: RoundPhase;
  total: number;
  /** Slots with a final outcome (given, refused, skipped). */
  done: number;
};

const OPEN: SlotState = {
  status: 'open',
  latest: null,
  possibleDoubleDose: false,
  givenEvents: [],
  history: [],
};

export function stateOf(
  states: ReadonlyMap<string, SlotState>,
  slot: { planId: string; slotAt: string },
): SlotState {
  return states.get(slotKey(slot)) ?? OPEN;
}

/**
 * Today's rounds in the order *Dnes* shows them (A1 § Round selection):
 * overdue rounds first, then the current one, later rounds, and finished
 * rounds collapsed at the end. "Current" is the earliest round with
 * outstanding doses whose time is at most 30 min away.
 */
export function todayRounds(
  rounds: readonly Round[],
  states: ReadonlyMap<string, SlotState>,
  now: Date,
): RoundProgress[] {
  let currentTaken = false;
  const progress = rounds.map((round): RoundProgress => {
    const total = round.slots.length;
    const done = round.slots.filter((slot) => !isOutstanding(stateOf(states, slot).status)).length;
    const at = Date.parse(round.slotAt);
    let phase: RoundPhase;
    if (done === total) phase = 'done';
    else if (at < now.getTime() - OVERDUE_AFTER_MS) phase = 'overdue';
    else if (!currentTaken && at <= now.getTime() + ROUND_LEAD_MS) {
      phase = 'current';
      currentTaken = true;
    } else phase = 'upcoming';
    return { round, phase, total, done };
  });
  const rank: Record<RoundPhase, number> = { overdue: 0, current: 1, upcoming: 2, done: 3 };
  return progress.sort(
    (a, b) => rank[a.phase] - rank[b.phase] || a.round.slotAt.localeCompare(b.round.slotAt),
  );
}
