import { describe, expect, it } from 'vitest';
import { chainRoot, correctionIndex } from './corrections.ts';
import { plannedCheckReminders } from '../rounds/reminders.ts';
import { checkReminderAt, dueChecks, tickCheckDates } from './follow-ups.ts';

const tick = (id: string, occurredAt: string, supersedesId: string | null = null) => ({
  id,
  kind: 'tick',
  childId: 'child-1',
  occurredAt,
  recordedAt: occurredAt,
  supersedesId,
  followUpOfId: null,
  data: {},
});
const followUp = (id: string, of: string, check: string) => ({
  id,
  kind: 'follow_up',
  childId: 'child-1',
  occurredAt: '2026-07-20T07:00:00.000Z',
  recordedAt: '2026-07-20T07:00:00.000Z',
  supersedesId: null,
  followUpOfId: of,
  data: { check },
});
const camp = { timeZone: 'Europe/Prague', endsOn: '2026-07-25' };

describe('corrections (M4.4, US-11)', () => {
  it('keeps the original and points to its latest correction', () => {
    const entries = [
      tick('a', '2026-07-17T05:44:00.000Z'),
      tick('b', '2026-07-17T06:00:00.000Z', 'a'),
      tick('c', '2026-07-17T07:00:00.000Z', 'b'),
    ];
    const index = correctionIndex(entries);
    expect(index.current.map((e) => e.id)).toEqual(['c']);
    expect(index.correctedBy.get('a')?.id).toBe('b');
    expect(index.latest('a')?.id).toBe('c');
    expect(chainRoot(new Map(entries.map((e) => [e.id, e])), 'c')).toBe('a');
  });
});

describe('tick follow-ups (M4.3, US-10)', () => {
  it('schedules day 3 and day 14 in camp days, also across midnight UTC', () => {
    expect(tickCheckDates('2026-07-17T05:44:00.000Z', 'Europe/Prague')).toEqual({
      day3: '2026-07-20',
      day14: '2026-07-31',
    });
    // 23:30 UTC on the 16th is already the 17th in Prague.
    expect(tickCheckDates('2026-07-16T23:30:00.000Z', 'Europe/Prague').day3).toBe('2026-07-20');
  });

  it('lists checks not yet done, marking those after the camp for the report', () => {
    const due = dueChecks([tick('a', '2026-07-17T05:44:00.000Z'), followUp('f', 'a', 'day3')], camp);
    expect(due).toEqual([
      { tickId: 'a', childId: 'child-1', check: 'day14', dueOn: '2026-07-31', afterCamp: true },
    ]);
  });

  it('uses the corrected time and counts follow-ups recorded against any version', () => {
    const entries = [
      tick('a', '2026-07-17T05:44:00.000Z'),
      tick('b', '2026-07-16T05:44:00.000Z', 'a'),
      followUp('f', 'b', 'day14'),
    ];
    expect(dueChecks(entries, camp)).toEqual([
      { tickId: 'a', childId: 'child-1', check: 'day3', dueOn: '2026-07-19', afterCamp: false },
    ]);
  });

  it('rings at 09:00 camp time', () => {
    expect(checkReminderAt('2026-07-20', 'Europe/Prague').toISOString()).toBe('2026-07-20T07:00:00.000Z');
  });
});

describe('check reminders (M4.3)', () => {
  it('rings once per day at 09:00 inside the window, never after the camp', () => {
    const reminders = plannedCheckReminders({
      campId: 'c',
      checks: [
        { tickId: 'a', childId: 'x', check: 'day3', dueOn: '2026-07-20', afterCamp: false },
        { tickId: 'b', childId: 'y', check: 'day3', dueOn: '2026-07-20', afterCamp: false },
        { tickId: 'a', childId: 'x', check: 'day14', dueOn: '2026-07-31', afterCamp: true },
      ],
      timeZone: 'Europe/Prague',
      now: new Date('2026-07-19T12:00:00Z'),
    });
    expect(reminders).toEqual([
      {
        id: 'check:c:2026-07-20',
        kind: 'check',
        at: '2026-07-20T07:00:00.000Z',
        title: 'Kontroly klíšťat',
        body: 'Dnes 2 kontroly',
        roundAt: null,
      },
    ]);
  });
});
