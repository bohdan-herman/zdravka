/** Czech formatting with `Intl` (03-components.md § Date, time and number display). */
const DATE = new Intl.DateTimeFormat('cs-CZ', {
  day: 'numeric',
  month: 'numeric',
  year: 'numeric',
  timeZone: 'UTC',
});

/** U+00A0: `11. 7. 2026` never breaks across lines, nor a date from its time (03 § Date). */
export const NBSP = '\u00a0';
const keepTogether = (text: string) => text.replace(/\s/g, NBSP);

/** `2026-07-11` → `11. 7. 2026` (a calendar date, no time zone involved). */
export function formatIsoDate(isoDate: string): string {
  return keepTogether(DATE.format(new Date(`${isoDate}T00:00:00Z`)));
}

/**
 * `12.–25. 7. 2026`, `28. 7.–3. 8. 2026`, `30. 12. 2026–2. 1. 2027`: the
 * shared month and year once, an en dash without spaces (03 § Date, mi-M28).
 */
export function formatDateRange(from: string, to: string): string {
  const [fromYear, fromMonth, fromDay] = from.split('-').map(Number);
  const [toYear, toMonth] = to.split('-').map(Number);
  const start =
    fromYear !== toYear
      ? formatIsoDate(from)
      : fromMonth !== toMonth
        ? `${fromDay}.${NBSP}${fromMonth}.`
        : `${fromDay}.`;
  return `${start}–${formatIsoDate(to)}`;
}

/** An instant in the given zone: `zítra 14:20`, `dnes 7:41` or `so 18. 7. 7:30`. */
export function formatInstant(instant: string, timeZone: string, now = new Date()): string {
  const date = new Date(instant);
  const dayKey = (d: Date) => new Intl.DateTimeFormat('en-CA', { timeZone }).format(d);
  const time = new Intl.DateTimeFormat('cs-CZ', { hour: 'numeric', minute: '2-digit', timeZone }).format(
    date,
  );
  const tomorrow = new Date(now.getTime() + 86_400_000);
  if (dayKey(date) === dayKey(now)) return `dnes${NBSP}${time}`;
  if (dayKey(date) === dayKey(tomorrow)) return `zítra${NBSP}${time}`;
  const day = new Intl.DateTimeFormat('cs-CZ', {
    weekday: 'short',
    day: 'numeric',
    month: 'numeric',
    timeZone,
  }).format(date);
  return keepTogether(`${day} ${time}`);
}

/** Today's calendar date in a zone, `YYYY-MM-DD`. */
export function todayIn(timeZone: string, now = new Date()): string {
  return new Intl.DateTimeFormat('en-CA', { timeZone }).format(now);
}

export function addDays(isoDate: string, days: number): string {
  const date = new Date(`${isoDate}T00:00:00Z`);
  date.setUTCDate(date.getUTCDate() + days);
  return date.toISOString().slice(0, 10);
}

/** `1 problém`, `3 problémy`, `5 problémů` (Czech plural forms; the number comes first). */
export function czPlural(n: number, one: string, few: string, many: string): string {
  const form = n === 1 ? one : n >= 2 && n <= 4 ? few : many;
  return `${n} ${form}`;
}

/** An instant's wall-clock time in the zone: `7:41`. */
export function formatClock(instant: string, timeZone: string): string {
  return new Intl.DateTimeFormat('cs-CZ', { hour: 'numeric', minute: '2-digit', timeZone }).format(
    new Date(instant),
  );
}

/** `2026-07-17` → `pá 17. 7.` */
export function formatWeekdayDate(isoDate: string): string {
  return keepTogether(
    new Intl.DateTimeFormat('cs-CZ', {
      weekday: 'short',
      day: 'numeric',
      month: 'numeric',
      timeZone: 'UTC',
    }).format(new Date(`${isoDate}T00:00:00Z`)),
  );
}

/** Calendar days from `from` to `to` (both `YYYY-MM-DD`). */
export function daysBetween(from: string, to: string): number {
  return Math.round((Date.parse(`${to}T00:00:00Z`) - Date.parse(`${from}T00:00:00Z`)) / 86_400_000);
}
