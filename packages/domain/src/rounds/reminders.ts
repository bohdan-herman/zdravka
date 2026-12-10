import { checkReminderAt, type DueCheck } from '../diary/follow-ups.ts';
import { slotKey, type Round } from './slots.ts';
import { stateOf } from './today.ts';
import type { SlotState } from './slot-state.ts';

/** ADR-0009: a rolling 48 h window, at most 48 round notifications (iOS keeps 64 in total). */
export const REMINDER_WINDOW_MS = 48 * 3_600_000;
export const MAX_ROUND_REMINDERS = 48;
export const MAX_AGAIN_REMINDERS = 10;
/** The "open the app" notification comes this long before the window runs out. */
export const SAFETY_NET_LEAD_MS = 2 * 3_600_000;
export const REMINDER_INTERVALS_MIN = [30, 60, 120] as const;
export type ReminderInterval = (typeof REMINDER_INTERVALS_MIN)[number];
export const DEFAULT_REMINDER_INTERVAL_MIN: ReminderInterval = 60;

export type ReminderKind = 'round' | 'again' | 'safety' | 'check';

/** A local notification the device should hold. Text has counts and times only, never names or health details (T-04). */
export type Reminder = {
  id: string;
  kind: ReminderKind;
  at: string;
  title: string;
  body: string;
  /** Where a tap leads: the round's instant on *Dnes*. */
  roundAt: string | null;
};

export function childCount(n: number): string {
  return `${n} ${n === 1 ? 'dítě' : n >= 2 && n <= 4 ? 'děti' : 'dětí'}`;
}

/**
 * The notifications this device should have scheduled for one camp now.
 * Deterministic ids let the scheduler diff instead of re-creating; a round
 * whose doses were all recorded (here or synced from another phone)
 * disappears, and a changed count updates its text.
 */
export function plannedReminders(input: {
  campId: string;
  rounds: readonly Round[];
  states: ReadonlyMap<string, SlotState>;
  now: Date;
  intervalMin: ReminderInterval;
}): Reminder[] {
  const now = input.now.getTime();
  const windowEnd = now + REMINDER_WINDOW_MS;

  const rounds: Reminder[] = [];
  for (const round of input.rounds) {
    const at = Date.parse(round.slotAt);
    if (at <= now || at >= windowEnd) continue;
    const open = round.slots.filter((slot) => stateOf(input.states, slot).status === 'open').length;
    if (open === 0) continue;
    rounds.push({
      id: `round:${input.campId}:${round.slotAt}`,
      kind: 'round',
      at: round.slotAt,
      title: `${round.time} · ${round.name}`,
      body: `Léky pro ${childCount(open)}`,
      roundAt: round.slotAt,
    });
    if (rounds.length === MAX_ROUND_REMINDERS) break;
  }

  const again: Reminder[] = [];
  for (const round of input.rounds) {
    for (const slot of round.slots) {
      const latest = stateOf(input.states, slot).latest;
      if (latest?.status !== 'absent') continue;
      const at = Date.parse(latest.recordedAt) + input.intervalMin * 60_000;
      if (at <= now) continue;
      again.push({
        id: `again:${input.campId}:${slotKey(slot)}`,
        kind: 'again',
        at: new Date(at).toISOString(),
        title: `Znovu: ${round.time} · ${round.name}`,
        body: 'Dítě, které nebylo na místě, ještě nemá léky.',
        roundAt: round.slotAt,
      });
    }
  }
  again.sort((a, b) => a.at.localeCompare(b.at));

  const reminders = [...rounds, ...again.slice(0, MAX_AGAIN_REMINDERS)];
  const last = rounds.at(-1);
  if (last) {
    const coveredUntil = rounds.length === MAX_ROUND_REMINDERS ? Date.parse(last.at) : windowEnd;
    const at = coveredUntil - SAFETY_NET_LEAD_MS;
    if (at > now) {
      reminders.push({
        id: `safety:${input.campId}`,
        kind: 'safety',
        at: new Date(at).toISOString(),
        title: 'Zdravka',
        body: 'Otevřete Zdravku, ať naplánuje další připomínky léků.',
        roundAt: null,
      });
    }
  }
  return reminders;
}

function checkCount(n: number): string {
  return `${n} ${n === 1 ? 'kontrola' : n >= 2 && n <= 4 ? 'kontroly' : 'kontrol'}`;
}

/**
 * Tick checks (ADR-0009): one notification at 09:00 camp time per day with
 * checks due, inside the 48 h window. Checks after the camp go to the report.
 */
export function plannedCheckReminders(input: {
  campId: string;
  checks: readonly DueCheck[];
  timeZone: string;
  now: Date;
}): Reminder[] {
  const now = input.now.getTime();
  const perDay = new Map<string, number>();
  for (const check of input.checks) {
    if (!check.afterCamp) perDay.set(check.dueOn, (perDay.get(check.dueOn) ?? 0) + 1);
  }
  return [...perDay]
    .map(([dueOn, n]) => ({ dueOn, n, at: checkReminderAt(dueOn, input.timeZone).getTime() }))
    .filter(({ at }) => at > now && at < now + REMINDER_WINDOW_MS)
    .sort((a, b) => a.at - b.at)
    .map(({ dueOn, n, at }) => ({
      id: `check:${input.campId}:${dueOn}`,
      kind: 'check' as const,
      at: new Date(at).toISOString(),
      title: 'Kontroly klíšťat',
      body: `Dnes ${checkCount(n)}`,
      roundAt: null,
    }));
}
