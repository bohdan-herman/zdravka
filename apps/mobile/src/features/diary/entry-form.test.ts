import { describe, expect, it } from '@jest/globals';
import {
  buildEntry,
  emptyForm,
  formFromEntry,
  parseTemperature,
  validateEntry,
  type EntryForm,
} from './entry-form';

const now = new Date('2026-07-17T12:20:00.000Z');
const meta = {
  id: '01980000-0000-7000-8000-000000000001',
  campId: '01980000-0000-7000-8000-000000000002',
  recordedAt: now.toISOString(),
  supersedesId: null,
  drugName: null,
};
const childId = '01980000-0000-7000-8000-000000000003';
const form = (overrides: Partial<EntryForm>): EntryForm => ({
  ...emptyForm('injury', childId, now),
  ...overrides,
});

describe('entry composer (A4, US-09)', () => {
  it('requires a summary and warns about a time in the future', () => {
    expect(validateEntry(form({}), now).errors.summary).toBe('Napište, co se stalo.');
    const future = validateEntry(form({ summary: 'x', occurredAt: '2026-07-17T13:00:00.000Z' }), now);
    expect(future).toEqual({ errors: {}, warning: 'Čas je v budoucnosti. Opravdu?' });
  });

  it('reads temperatures with a decimal comma inside 34–43 °C', () => {
    expect(parseTemperature('37,5')).toBe(37.5);
    expect(parseTemperature('38.2')).toBe(38.2);
    expect(parseTemperature('')).toBeNull();
    expect(parseTemperature('44')).toBe('invalid');
    expect(parseTemperature('teplo')).toBe('invalid');
    expect(
      validateEntry(form({ kind: 'illness', summary: 'Horečka', temperature: '50' }), now).errors,
    ).toEqual({
      temperature: 'Teplota mezi 34 a 43 °C, např. 37,5.',
    });
  });

  it('needs a place for a tick and names the summary after the region', () => {
    const tick = form({ kind: 'tick' });
    expect(validateEntry(tick, now).errors).toEqual({ bodyPoint: 'Ukažte na mapě, kde klíště bylo.' });
    const placed = { ...tick, bodyPoint: { view: 'front' as const, x: 0.62, y: 0.74, region: 'knee_l' } };
    const entry = buildEntry(placed, meta);
    expect(entry).toMatchObject({
      kind: 'tick',
      summary: 'Klíště · levé koleno',
      data: { removedWhole: true, removedAt: placed.occurredAt },
    });
  });

  it('round-trips an entry through a correction form', () => {
    const entry = buildEntry(
      form({
        kind: 'illness',
        summary: 'Horečka',
        temperature: '38,4',
        details: 'Spí',
        parentVisible: false,
      }),
      meta,
    );
    const again = formFromEntry(entry);
    expect(again).toMatchObject({
      kind: 'illness',
      summary: 'Horečka',
      temperature: '38,4',
      parentVisible: false,
    });
    if (!again) throw new Error('no form');
    expect(buildEntry(again, { ...meta, supersedesId: entry.id })).toMatchObject({
      supersedesId: entry.id,
      data: { temperatureC: 38.4 },
    });
  });

  it('records a parent contact with whom and how', () => {
    const entry = buildEntry(
      form({
        kind: 'parent_contact',
        summary: 'Volala mamince',
        contactName: 'Petra Nováková',
        channel: 'phone',
      }),
      meta,
    );
    expect(entry).toMatchObject({ data: { contactName: 'Petra Nováková', channel: 'phone' } });
  });
});
