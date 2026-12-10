import type { ParentFailure } from './api.ts';

/**
 * Czech dates (03 § Date): day and month joined by no-break spaces, so
 * *11. 7.* never breaks; no year inside the camp year (B1: *12.–25. 7.*).
 */
const NBSP = '\u00a0';
const WEEKDAY = ['neděle', 'pondělí', 'úterý', 'středa', 'čtvrtek', 'pátek', 'sobota'] as const;
/** *až v sobotu 11. 7.* — the weekday after *v/ve* is in the accusative. */
const ON_WEEKDAY = [
  'v neděli',
  'v pondělí',
  'v úterý',
  've středu',
  've čtvrtek',
  'v pátek',
  'v sobotu',
] as const;

const clock = new Intl.DateTimeFormat('cs-CZ', { hour: 'numeric', minute: '2-digit' });

const utc = (isoDate: string) => new Date(`${isoDate}T00:00:00Z`);
const dm = (day: number, month: number) => `${day}.${NBSP}${month}.`;
const dmy = (day: number, month: number, year: number) => `${dm(day, month)}${NBSP}${year}`;

export function campRange(startsOn: string, endsOn: string): string {
  const start = utc(startsOn);
  const end = utc(endsOn);
  if (start.getUTCMonth() === end.getUTCMonth()) {
    return `${start.getUTCDate()}.–${dm(end.getUTCDate(), end.getUTCMonth() + 1)}`;
  }
  return `${shortDate(startsOn)} – ${shortDate(endsOn)}`;
}

/** *Neděle 12. 7. 2026* (B2 date box). */
export const longDate = (isoDate: string) => {
  const date = utc(isoDate);
  const weekday = WEEKDAY[date.getUTCDay()] ?? '';
  return `${weekday.charAt(0).toUpperCase()}${weekday.slice(1)} ${dmy(date.getUTCDate(), date.getUTCMonth() + 1, date.getUTCFullYear())}`;
};

/** *v sobotu 11. 7.*; the year only when it is not the camp's. */
export function onDate(isoDate: string, campYear: number): string {
  const date = utc(isoDate);
  const day = date.getUTCDate();
  const month = date.getUTCMonth() + 1;
  const year = date.getUTCFullYear();
  return `${ON_WEEKDAY[date.getUTCDay()] ?? ''} ${year === campYear ? dm(day, month) : dmy(day, month, year)}`;
}

/** N-W1: closes a sentence without a second full stop after a date such as *11. 7.* */
export const endSentence = (text: string) => (text.endsWith('.') ? text : `${text}.`);

export const shortDate = (isoDate: string) => {
  const date = utc(isoDate);
  return dm(date.getUTCDate(), date.getUTCMonth() + 1);
};
export const timeOf = (instant: string | number) => clock.format(new Date(instant));
/** An instant in the reader's own time zone: *12. 7. 7:36*. */
export const dateTimeOf = (instant: string) => {
  const date = new Date(instant);
  return `${dm(date.getDate(), date.getMonth() + 1)}${NBSP}${timeOf(instant)}`;
};

/** Network and server answers of B1/B2 shown inline (callout). Nothing about the child. */
export const FAILURE_COPY: Record<ParentFailure, string> = {
  invalid_link: 'Tento odkaz už neplatí. Požádejte zdravotníka tábora o nový.',
  gone: 'Tábor skončil a jeho data se podle zákona smazala.',
  offline: 'Odeslání se nepovedlo, spojení spadlo. Odpovědi zůstaly uložené.',
  too_early: 'Prohlášení jde podepsat nejdříve den před odjezdem.',
  too_many_documents: 'Víc dokumentů už nahrát nejde.',
  rejected: 'Něco ve formuláři server nepřijal. Zkontrolujte odpovědi a zkuste to znovu.',
  server: 'Server teď neodpovídá. Odpovědi zůstaly uložené, zkuste to za chvíli.',
};

/** Full-page states when the link itself cannot be used (03 § Error states: H1 + next step). */
export type LinkFailureCopy = { title: string; body: string; retry: boolean };

export function linkFailureCopy(failure: ParentFailure, page: 'form' | 'report'): LinkFailureCopy {
  switch (failure) {
    case 'invalid_link':
      return { title: 'Tento odkaz už neplatí.', body: 'Požádejte zdravotníka tábora o nový.', retry: false };
    case 'gone':
      return page === 'report'
        ? {
            title: 'Zpráva už není k dispozici.',
            body: 'Data tábora se po 6 měsících podle zákona smazala.',
            retry: false,
          }
        : {
            title: 'Tábor skončil a jeho data se smazala.',
            body: 'Zdravotní záznamy se podle zákona mažou 6 měsíců po táboře.',
            retry: false,
          };
    case 'offline':
      return {
        title: page === 'report' ? 'Zprávu se nepodařilo načíst.' : 'Formulář se nepodařilo načíst.',
        body: 'Zkontrolujte připojení a zkuste to znovu.',
        retry: true,
      };
    default:
      return {
        title: 'Server teď neodpovídá.',
        body:
          page === 'report'
            ? 'Zkuste to za chvíli.'
            : 'Odpovědi, které už máte rozepsané, zůstaly uložené. Zkuste to za chvíli.',
        retry: true,
      };
  }
}

export const OFFLINE_BANNER = 'Jste offline. Vyplňovat můžete dál, odeslat půjde, až bude signál.';
