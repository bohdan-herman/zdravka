import { describe, expect, it } from 'vitest';
import { campRange, dateTimeOf, endSentence, linkFailureCopy, longDate, onDate, shortDate } from './copy.ts';

const nb = (text: string) => text.replaceAll(' ', '\u00a0');

describe('parent form dates (cs-CZ)', () => {
  it('formats the camp range like the design, with no-break spaces inside dates', () => {
    expect(campRange('2026-07-12', '2026-07-25')).toBe(nb('12.–25. 7.'));
    expect(campRange('2026-07-28', '2026-08-08')).toBe(`${nb('28. 7.')} – ${nb('8. 8.')}`);
    expect(longDate('2026-07-12')).toBe(`Neděle ${nb('12. 7. 2026')}`);
    expect(shortDate('2026-07-12')).toBe(nb('12. 7.'));
  });

  it('puts the weekday in the accusative and drops the camp year (MJ-3)', () => {
    expect(onDate('2026-07-11', 2026)).toBe(`v sobotu ${nb('11. 7.')}`);
    expect(onDate('2026-07-15', 2026)).toBe(`ve středu ${nb('15. 7.')}`);
    expect(onDate('2026-07-16', 2026)).toBe(`ve čtvrtek ${nb('16. 7.')}`);
    expect(onDate('2026-07-12', 2026)).toBe(`v neděli ${nb('12. 7.')}`);
    expect(onDate('2027-01-01', 2026)).toBe(`v pátek ${nb('1. 1. 2027')}`);
  });

  it('ends a sentence on a date with a single full stop (N-W1)', () => {
    expect(`až ${endSentence(onDate('2026-07-11', 2026))}`).toBe(`až v sobotu ${nb('11. 7.')}`);
    expect(endSentence(onDate('2027-01-01', 2026))).toBe(`v pátek ${nb('1. 1. 2027')}.`);
    expect(endSentence('Odkaz platí')).toBe('Odkaz platí.');
  });

  it('shows an instant in local time without breaking the date', () => {
    const text = dateTimeOf('2026-07-12T05:36:00.000Z');
    expect(text).not.toContain(' ');
    expect(text).toMatch(/^\d{1,2}\.\u00a0\d{1,2}\.\u00a0\d{1,2}:\d{2}$/);
  });

  it('gives each unusable link a heading and a next step (mi-W3)', () => {
    expect(linkFailureCopy('invalid_link', 'form')).toEqual({
      title: 'Tento odkaz už neplatí.',
      body: 'Požádejte zdravotníka tábora o nový.',
      retry: false,
    });
    expect(linkFailureCopy('server', 'form').title).toBe('Server teď neodpovídá.');
    expect(linkFailureCopy('offline', 'report').retry).toBe(true);
    expect(linkFailureCopy('gone', 'report').title).toBe('Zpráva už není k dispozici.');
  });
});
