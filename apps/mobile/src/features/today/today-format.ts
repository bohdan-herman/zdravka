import type { LocalCamp } from '../../local-db/camps-repo';
import { daysBetween, formatWeekdayDate } from '../../ui/format';

/** *Dnes* subtitle (A1): `pá 17. 7. · den 6 ze 14 · Bobří řeka 2026`; the day count only during the camp. */
export function todaySubtitle(today: string, camp: Pick<LocalCamp, 'name' | 'startsOn' | 'endsOn'>): string {
  const parts = [formatWeekdayDate(today)];
  if (today >= camp.startsOn && today <= camp.endsOn) {
    parts.push(
      `den ${daysBetween(camp.startsOn, today) + 1} ze ${daysBetween(camp.startsOn, camp.endsOn) + 1}`,
    );
  }
  parts.push(camp.name);
  return parts.join(' · ');
}

const OUTCOME = { given: 'Podáno', refused: 'Odmítnuto', absent: 'Není tu', skipped: 'Nepodáno' } as const;

/** The undo toast (03 § Dose row): `Podáno · Matyáš Procházka`. */
export function recordedToast(outcome: keyof typeof OUTCOME, childName: string): string {
  return `${OUTCOME[outcome]} · ${childName}`;
}
