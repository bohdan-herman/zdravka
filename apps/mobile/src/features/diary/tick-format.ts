import { tickCheckDates } from '@zdravka/domain';
import { formatWeekdayDate } from '../../ui/format';

/**
 * The consequence line next to *Uložit klíště* (A5): when the checks are,
 * and that checks after the camp go to the parents' report.
 */
export function checksLine(occurredAt: string, timeZone: string, campEndsOn: string): string {
  const { day3, day14 } = tickCheckDates(occurredAt, timeZone);
  const after = [day3, day14].some((day) => day > campEndsOn);
  return `Kontroly ${formatWeekdayDate(day3)} a ${formatWeekdayDate(day14)}${after ? ' (po táboře → zpráva rodičům)' : ''}`;
}
