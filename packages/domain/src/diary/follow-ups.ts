import { addDays, toLocal, zonedInstant } from '../rounds/zoned.ts';
import { chainRoot, correctionIndex, type ChainEntry } from './corrections.ts';

export type FollowUpCheck = 'day3' | 'day14';
export const FOLLOW_UP_DAYS: Record<FollowUpCheck, number> = { day3: 3, day14: 14 };
/** Checks ring at 09:00 camp time (ADR-0009). */
export const CHECK_REMINDER_TIME = '09:00';

export type DueCheck = {
  /** The first entry of the tick's correction chain: follow-up entries point at it. */
  tickId: string;
  childId: string;
  check: FollowUpCheck;
  /** Camp-local date the check is due. */
  dueOn: string;
  /** After the camp: the check goes to the parent report instead of *Dnes*. */
  afterCamp: boolean;
};

/** When a tick found at `foundAt` needs its checks (US-10): +3 and +14 camp-local days. */
export function tickCheckDates(foundAt: string, timeZone: string): Record<FollowUpCheck, string> {
  const day = toLocal(new Date(foundAt), timeZone).date;
  return { day3: addDays(day, FOLLOW_UP_DAYS.day3), day14: addDays(day, FOLLOW_UP_DAYS.day14) };
}

type TickLike = ChainEntry & { kind: string; childId: string; occurredAt: string };
type FollowUpLike = ChainEntry & { kind: string; followUpOfId: string | null; data: { check?: unknown } };

/**
 * Checks still to do (A1 *Kontroly*, M4.3): every current tick, minus the
 * checks a `follow_up` entry already recorded for any version of that tick.
 */
export function dueChecks(
  entries: readonly (TickLike | FollowUpLike)[],
  camp: { timeZone: string; endsOn: string },
): DueCheck[] {
  const byId = new Map(entries.map((entry) => [entry.id, entry]));
  const done = new Set(
    entries
      .filter((entry): entry is FollowUpLike => entry.kind === 'follow_up' && 'followUpOfId' in entry)
      .flatMap((entry) =>
        entry.followUpOfId ? [`${chainRoot(byId, entry.followUpOfId)}:${String(entry.data.check)}`] : [],
      ),
  );
  const ticks = correctionIndex(entries.filter((entry): entry is TickLike => entry.kind === 'tick')).current;
  return ticks.flatMap((tick) => {
    const root = chainRoot(byId, tick.id);
    const dates = tickCheckDates(tick.occurredAt, camp.timeZone);
    return (['day3', 'day14'] as const).flatMap((check) =>
      done.has(`${root}:${check}`)
        ? []
        : [
            {
              tickId: root,
              childId: tick.childId,
              check,
              dueOn: dates[check],
              afterCamp: dates[check] > camp.endsOn,
            },
          ],
    );
  });
}

/** The instant a check reminder rings on its due date. */
export function checkReminderAt(dueOn: string, timeZone: string): Date {
  return zonedInstant(dueOn, CHECK_REMINDER_TIME, timeZone);
}
