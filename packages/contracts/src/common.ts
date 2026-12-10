import { z } from 'zod';

export const Uuid = z.uuid();
/** A calendar date `YYYY-MM-DD` (camp-local; no time zone involved). */
export const IsoDate = z.iso.date();
/** An instant with an explicit offset, e.g. `2026-07-18T07:30:00+02:00` or `…Z`. */
export const Instant = z.iso.datetime({ offset: true });

/** IANA zone names as Postgres and `Intl` know them (`Europe/Prague`). */
export const TimeZone = z
  .string()
  .max(64)
  .regex(/^[A-Za-z]+(?:\/[A-Za-z0-9_+-]+){1,2}$/);

/** A zone this runtime's `Intl` can format in: rejects well-formed names like `Foo/Bar` (L-6). */
export function isKnownTimeZone(zone: string): boolean {
  try {
    new Intl.DateTimeFormat('en', { timeZone: zone });
    return true;
  } catch {
    return false;
  }
}

/** One line typed by a person: trimmed, no control characters. */
export function personText(min: number, max: number) {
  return z
    .string()
    .trim()
    .min(min)
    .max(max)
    .regex(/^[^\p{Cc}]*$/u, 'control characters are not allowed');
}

/** Free text that may contain line breaks and tabs, but no other control characters. */
export function multilineText(max: number) {
  return z
    .string()
    .max(max)
    .refine((text) => !/[^\P{Cc}\t\n\r]/u.test(text), 'control characters are not allowed');
}
