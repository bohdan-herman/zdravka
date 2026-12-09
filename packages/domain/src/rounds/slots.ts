import { addDays, toLocal, zonedInstant } from './zoned.ts';

/** What slot expansion needs from a plan (a `PlanDto` fits). */
export type SchedulePlan = {
  id: string;
  childId: string;
  scheduleTimes: readonly string[];
  asNeeded: boolean;
  startsOn: string;
  endsOn: string | null;
  discontinuedAt: string | null;
};

/** One scheduled dose: a plan at a wall-clock time on a camp-local date. */
export type Slot = {
  planId: string;
  childId: string;
  /** ISO instant; with `planId` the identity of the slot (dose events carry it). */
  slotAt: string;
  /** The camp-local date the slot was planned for (a 00:30 dose belongs to its own date). */
  date: string;
  time: string;
};

/**
 * Every scheduled dose with `from ≤ slotAt < to` (US-05). As-needed plans
 * have no slots; a discontinued plan keeps its slots before the moment it
 * was discontinued; children who left keep only earlier slots.
 */
export function expandSlots(
  plans: readonly SchedulePlan[],
  window: { from: Date; to: Date; timeZone: string },
  departedAt: ReadonlyMap<string, string> = new Map(),
): Slot[] {
  const firstDate = addDays(toLocal(window.from, window.timeZone).date, -1);
  const lastDate = addDays(toLocal(window.to, window.timeZone).date, 1);
  const slots: Slot[] = [];
  for (const plan of plans) {
    if (plan.asNeeded) continue;
    const stopAt = Math.min(
      plan.discontinuedAt ? Date.parse(plan.discontinuedAt) : Infinity,
      departedAt.has(plan.childId) ? Date.parse(departedAt.get(plan.childId) ?? '') : Infinity,
    );
    // A wall-clock time the spring DST change skips lands an hour later; when the plan
    // already has a dose then, it is one slot (one dose, one record key), not two. Latest
    // times go first, so the slot keeps the time the clock really shows.
    const taken = new Set<number>();
    for (let date = firstDate; date <= lastDate; date = addDays(date, 1)) {
      if (date < plan.startsOn || (plan.endsOn !== null && date > plan.endsOn)) continue;
      for (const time of [...plan.scheduleTimes].sort().reverse()) {
        const at = zonedInstant(date, time, window.timeZone);
        const ms = at.getTime();
        if (ms < window.from.getTime() || ms >= window.to.getTime() || ms >= stopAt || taken.has(ms))
          continue;
        taken.add(ms);
        slots.push({ planId: plan.id, childId: plan.childId, slotAt: at.toISOString(), date, time });
      }
    }
  }
  return slots.sort((a, b) => a.slotAt.localeCompare(b.slotAt) || a.planId.localeCompare(b.planId));
}

/** Slots due at the same instant: one round, one notification ("07:30 · Ranní léky"). */
export type Round = { slotAt: string; date: string; time: string; name: string; slots: Slot[] };

/** Czech round names by planned wall-clock time (A1). */
export function roundName(time: string): string {
  const hour = Number(time.slice(0, 2));
  if (hour < 5) return 'Noční léky';
  if (hour < 10) return 'Ranní léky';
  if (hour < 14) return 'Polední léky';
  if (hour < 18) return 'Odpolední léky';
  if (hour < 21) return 'Večerní léky';
  return 'Na noc';
}

export function groupIntoRounds(slots: readonly Slot[]): Round[] {
  const rounds = new Map<string, Round>();
  for (const slot of slots) {
    const round = rounds.get(slot.slotAt);
    if (round) round.slots.push(slot);
    else
      rounds.set(slot.slotAt, {
        slotAt: slot.slotAt,
        date: slot.date,
        time: slot.time,
        name: roundName(slot.time),
        slots: [slot],
      });
  }
  return [...rounds.values()].sort((a, b) => a.slotAt.localeCompare(b.slotAt));
}

/** The identity of a slot, for maps and notification ids. */
export function slotKey(slot: { planId: string; slotAt: string }): string {
  return `${slot.planId}@${slot.slotAt}`;
}
