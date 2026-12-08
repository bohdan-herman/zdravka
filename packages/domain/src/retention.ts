/**
 * Retention rule of Act 258/2000 Sb., § 11(1)(e): health records of a camp are
 * kept for 6 months after the camp ends, then purged (US-21).
 *
 * Dates are calendar dates (`YYYY-MM-DD`) in the camp's time zone, so no time
 * zone arithmetic is involved. The result matches Postgres
 * `date + interval '6 months'`: a day that does not exist in the target month
 * is clamped to its last day (31 Aug → 28/29 Feb).
 */
export const RETENTION_MONTHS = 6;

const ISO_DATE = /^(\d{4})-(\d{2})-(\d{2})$/;

export function purgeAfter(endsOn: string): string {
  const match = ISO_DATE.exec(endsOn);
  if (!match) throw new RangeError(`not an ISO date: ${endsOn}`);
  const [, y, m, d] = match.map(Number) as [number, number, number, number];
  if (!isCalendarDate(y, m, d)) throw new RangeError(`not a calendar date: ${endsOn}`);

  const monthIndex = m - 1 + RETENTION_MONTHS;
  const year = y + Math.floor(monthIndex / 12);
  const month = (monthIndex % 12) + 1;
  const day = Math.min(d, daysInMonth(year, month));
  return `${pad(year, 4)}-${pad(month, 2)}-${pad(day, 2)}`;
}

function daysInMonth(year: number, month: number): number {
  return new Date(Date.UTC(year, month, 0)).getUTCDate();
}

function isCalendarDate(y: number, m: number, d: number): boolean {
  return m >= 1 && m <= 12 && d >= 1 && d <= daysInMonth(y, m);
}

function pad(n: number, width: number): string {
  return String(n).padStart(width, '0');
}
