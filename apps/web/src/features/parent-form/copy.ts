import type { ParentFailure } from './api.ts';

/** Czech dates without the year when it is the camp's (B1: *12.–25. 7.*). */
const dayMonth = new Intl.DateTimeFormat('cs-CZ', { day: 'numeric', month: 'numeric', timeZone: 'UTC' });
const weekdayDate = new Intl.DateTimeFormat('cs-CZ', {
  weekday: 'long',
  day: 'numeric',
  month: 'numeric',
  year: 'numeric',
  timeZone: 'UTC',
});
const clock = new Intl.DateTimeFormat('cs-CZ', { hour: 'numeric', minute: '2-digit' });

const utc = (isoDate: string) => new Date(`${isoDate}T00:00:00Z`);

export function campRange(startsOn: string, endsOn: string): string {
  const start = utc(startsOn);
  const end = utc(endsOn);
  if (start.getUTCMonth() === end.getUTCMonth()) {
    return `${start.getUTCDate()}.–${dayMonth.format(end)}`;
  }
  return `${dayMonth.format(start)} – ${dayMonth.format(end)}`;
}

export const longDate = (isoDate: string) => {
  const text = weekdayDate.format(utc(isoDate));
  return text.charAt(0).toUpperCase() + text.slice(1);
};
export const shortDate = (isoDate: string) => dayMonth.format(utc(isoDate));
export const timeOf = (instant: string | number) => clock.format(new Date(instant));
export const dateTimeOf = (instant: string) => `${dayMonth.format(new Date(instant))} ${timeOf(instant)}`;

/** Unrecoverable and network states of B1/B2. Nothing about the child is shown. */
export const FAILURE_COPY: Record<ParentFailure, string> = {
  invalid_link: 'Tento odkaz už neplatí. Požádejte zdravotníka tábora o nový.',
  gone: 'Tábor skončil a jeho data se podle zákona smazala.',
  offline: 'Odeslání se nepovedlo, spojení spadlo. Odpovědi zůstaly uložené.',
  too_early: 'Prohlášení jde podepsat nejdříve den před odjezdem.',
  rejected: 'Něco ve formuláři server nepřijal. Zkontrolujte odpovědi a zkuste to znovu.',
  server: 'Něco se pokazilo na naší straně. Odpovědi zůstaly uložené, zkuste to za chvíli.',
};

export const OFFLINE_BANNER = 'Jste offline. Vyplňovat můžete dál, odeslat půjde, až bude signál.';
