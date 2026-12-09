import type { ParentReportResponse, ReportEntry } from '@zdravka/contracts';
import { addDays, FOLLOW_UP_DAYS, regionLabel, toLocal } from '@zdravka/domain';
import { countOf, plural } from '../../ui/plural.ts';

/** Three numbers at the top of B3: ticks, injuries, doses given. */
export function reportCounts(report: ParentReportResponse) {
  return {
    ticks: report.entries.filter((entry) => entry.kind === 'tick').length,
    injuries: report.entries.filter((entry) => entry.kind === 'injury').length,
    dosesGiven: report.medications.reduce((sum, med) => sum + med.given, 0),
  };
}

export type NumberedEntry = ReportEntry & { number: number };

/** A tick or an injury with a place: it gets a pin on the body map. */
const isMapped = (entry: ReportEntry) =>
  (entry.kind === 'tick' || entry.kind === 'injury') && entry.bodyPoint !== null;

/** Ticks and injuries with a place: list order is the pin numbering (B3 edge: pins 1–5). */
export function mappedEntries(entries: readonly ReportEntry[]): NumberedEntry[] {
  return entries.filter(isMapped).map((entry, index) => ({ ...entry, number: index + 1 }));
}

/** Everything without a pin, decided per entry, not by time and summary (QA-WEB-1). */
export function otherEntries(entries: readonly ReportEntry[]): ReportEntry[] {
  return entries.filter((entry) => !isMapped(entry));
}

/**
 * *Na co dávat pozor* (only when something applies): a tick place is
 * watched for 14 days, so a tick whose watch ends after the camp is listed.
 */
export function watchItems(report: ParentReportResponse): string[] {
  const zone = report.camp.timezone;
  return report.entries
    .filter((entry) => entry.kind === 'tick')
    .map((entry) => {
      const until = addDays(toLocal(new Date(entry.occurredAt), zone).date, FOLLOW_UP_DAYS.day14);
      return { entry, until };
    })
    .filter(({ until }) => until > report.camp.endsOn)
    .map(({ entry, until }) => {
      const place = entry.bodyPoint ? regionLabel(entry.bodyPoint.region) : 'místo kousnutí';
      return `Klíště (${place}): sledujte místo do ${czechDate(until)}. Zarudnutí, které se zvětšuje, ukažte lékaři.`;
    });
}

/** *5. 8. 2026* with no-break spaces (03 § Date). */
export function czechDate(isoDate: string): string {
  const [year, month, day] = isoDate.split('-').map(Number);
  return `${day}.\u00a0${month}.\u00a0${year}`;
}

/** Labels of the three counts, in the right plural (mi-W5). */
export const countLabels = (counts: ReturnType<typeof reportCounts>) => ({
  ticks: plural(counts.ticks, { one: 'klíště', few: 'klíšťata', other: 'klíšťat' }),
  injuries: plural(counts.injuries, { one: 'úraz', few: 'úrazy', other: 'úrazů' }),
  dosesGiven: plural(counts.dosesGiven, {
    one: 'podaná dávka',
    few: 'podané dávky',
    other: 'podaných dávek',
  }),
});

/**
 * The wrong-date message of the gate (B3, H-2): how many tries are left,
 * when the server says so.
 */
export function wrongDateText(attemptsLeft: number | null): string {
  if (attemptsLeft === null) return 'Datum nesouhlasí. Zkontrolujte ho a zkuste to znovu.';
  return `Datum nesouhlasí. Zkontrolujte ho, máte ještě ${countOf(attemptsLeft, {
    one: 'pokus',
    few: 'pokusy',
    other: 'pokusů',
  })}.`;
}

/** Day · Month · Year fields → ISO date, or null when it is not a real date. */
export function birthDateFrom(day: string, month: string, year: string): string | null {
  if (!/^\d{1,2}$/.test(day) || !/^\d{1,2}$/.test(month) || !/^\d{4}$/.test(year)) return null;
  const iso = `${year}-${month.padStart(2, '0')}-${day.padStart(2, '0')}`;
  const date = new Date(`${iso}T00:00:00Z`);
  return Number.isNaN(date.getTime()) || date.toISOString().slice(0, 10) !== iso ? null : iso;
}

export function dosesLine(med: { given: number; refused: number; asNeeded: boolean }): string {
  const given = med.asNeeded ? `podáno ${med.given}×` : `podáno ${med.given}`;
  return med.refused > 0 ? `${given} · ${med.refused} odmítnuto` : given;
}
