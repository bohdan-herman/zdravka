import { describe, expect, it } from '@jest/globals';
import { buildFollowUp, findingNoteRequired, informParents } from './follow-up-form';

describe('tick follow-up check (A6)', () => {
  it('requires a note and a call to the parents only when something is wrong', () => {
    expect([findingNoteRequired('ok'), findingNoteRequired('redness'), findingNoteRequired('other')]).toEqual(
      [false, true, true],
    );
    expect([informParents('redness'), informParents('fever'), informParents('other')]).toEqual([
      true,
      true,
      false,
    ]);
  });

  it('appends a follow_up entry pointing at the tick', () => {
    const entry = buildFollowUp({
      id: '01980000-0000-7000-8000-000000000001',
      campId: '01980000-0000-7000-8000-000000000002',
      childId: '01980000-0000-7000-8000-000000000003',
      tickId: '01980000-0000-7000-8000-000000000004',
      check: 'day3',
      finding: 'redness',
      note: ' Kroužek 2 cm ',
      now: new Date('2026-07-20T07:05:00.000Z'),
    });
    expect(entry).toMatchObject({
      kind: 'follow_up',
      followUpOfId: '01980000-0000-7000-8000-000000000004',
      summary: 'Kontrola klíštěte · den 3 · Zarudnutí',
      details: 'Kroužek 2 cm',
      data: { check: 'day3', finding: 'redness' },
    });
  });
});
