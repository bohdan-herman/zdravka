import fc from 'fast-check';
import { describe, expect, it } from 'vitest';
import { plannedReminders, MAX_ROUND_REMINDERS } from './reminders.ts';
import { slotState, slotStates, type SlotEvent } from './slot-state.ts';
import { expandSlots, groupIntoRounds, slotKey, type SchedulePlan } from './slots.ts';
import { todayRounds } from './today.ts';
import { toLocal } from './zoned.ts';

const PRAGUE = 'Europe/Prague';
const plan = (overrides: Partial<SchedulePlan> = {}): SchedulePlan => ({
  id: 'plan-1',
  childId: 'child-1',
  scheduleTimes: ['07:30', '19:30'],
  asNeeded: false,
  startsOn: '2026-07-11',
  endsOn: null,
  discontinuedAt: null,
  ...overrides,
});
const event = (overrides: Partial<SlotEvent>): SlotEvent => ({
  id: 'e',
  status: 'given',
  recordedAt: '2026-07-15T17:31:00.000Z',
  recordedByName: 'Tereza',
  deviceId: 'phone-a',
  ...overrides,
});

describe('expandSlots (M3.1)', () => {
  it('expands wall-clock times in the camp time zone within the window', () => {
    const slots = expandSlots([plan()], {
      from: new Date('2026-07-15T00:00:00Z'),
      to: new Date('2026-07-16T00:00:00Z'),
      timeZone: PRAGUE,
    });
    expect(slots.map((s) => [s.slotAt, s.date, s.time])).toEqual([
      ['2026-07-15T05:30:00.000Z', '2026-07-15', '07:30'],
      ['2026-07-15T17:30:00.000Z', '2026-07-15', '19:30'],
    ]);
  });

  it('keeps 07:30 at 07:30 over the DST weekend', () => {
    const slots = expandSlots([plan({ startsOn: '2026-03-27', scheduleTimes: ['07:30'] })], {
      from: new Date('2026-03-27T00:00:00Z'),
      to: new Date('2026-03-31T00:00:00Z'),
      timeZone: PRAGUE,
    });
    expect(slots.map((s) => toLocal(new Date(s.slotAt), PRAGUE).time)).toEqual([
      '07:30',
      '07:30',
      '07:30',
      '07:30',
    ]);
    expect(slots.map((s) => s.slotAt)).toEqual([
      '2026-03-27T06:30:00.000Z',
      '2026-03-28T06:30:00.000Z',
      '2026-03-29T05:30:00.000Z',
      '2026-03-30T05:30:00.000Z',
    ]);
  });

  it('skips as-needed plans, dates outside the plan and slots after discontinuation or departure', () => {
    const window = {
      from: new Date('2026-07-10T00:00:00Z'),
      to: new Date('2026-07-20T00:00:00Z'),
      timeZone: PRAGUE,
    };
    expect(expandSlots([plan({ asNeeded: true })], window)).toEqual([]);
    expect(expandSlots([plan({ endsOn: '2026-07-11' })], window)).toHaveLength(2);
    expect(expandSlots([plan({ discontinuedAt: '2026-07-11T12:00:00Z' })], window)).toHaveLength(1);
    expect(expandSlots([plan()], window, new Map([['child-1', '2026-07-12T06:00:00Z']]))).toHaveLength(3);
  });

  it('makes one slot when the spring gap moves a dose onto the next one of the same plan', () => {
    const slots = expandSlots([plan({ scheduleTimes: ['02:00', '03:00'], startsOn: '2026-03-29' })], {
      from: new Date('2026-03-28T23:00:00Z'),
      to: new Date('2026-03-29T22:00:00Z'),
      timeZone: PRAGUE,
    });
    expect(slots.map((s) => [s.slotAt, s.time])).toEqual([['2026-03-29T01:00:00.000Z', '03:00']]);
  });

  it('gives every slot a local time from the plan on a date inside it (property, DST weekends included)', () => {
    const times = fc.uniqueArray(
      fc
        .tuple(fc.integer({ min: 0, max: 23 }), fc.constantFrom(0, 15, 30, 45))
        .map(([h, m]) => `${String(h).padStart(2, '0')}:${String(m).padStart(2, '0')}`),
      { minLength: 1, maxLength: 6 },
    );
    const starts = fc.constantFrom('2026-03-25', '2026-07-11', '2026-10-22');
    fc.assert(
      fc.property(times, starts, fc.integer({ min: 0, max: 6 }), (scheduleTimes, startsOn, days) => {
        const from = new Date(`${startsOn}T00:00:00Z`);
        const to = new Date(from.getTime() + (days + 1) * 86_400_000);
        const slots = expandSlots([plan({ scheduleTimes, startsOn })], { from, to, timeZone: PRAGUE });
        for (const slot of slots) {
          const at = Date.parse(slot.slotAt);
          expect(at >= from.getTime() && at < to.getTime()).toBe(true);
          expect(slot.date >= startsOn).toBe(true);
          expect(scheduleTimes).toContain(slot.time);
        }
        expect(new Set(slots.map(slotKey)).size).toBe(slots.length);
      }),
      { numRuns: 500 },
    );
  });
});

describe('slotState (M3.1, US-08)', () => {
  it('is open without events and after an undo', () => {
    expect(slotState([]).status).toBe('open');
    const undone = slotState([
      event({ id: 'a' }),
      event({ id: 'b', status: 'undone', recordedAt: '2026-07-15T17:32:00.000Z' }),
    ]);
    expect(undone.status).toBe('open');
    expect(undone.history).toHaveLength(2);
  });

  it('lets the latest record win', () => {
    const state = slotState([
      event({ id: 'b', status: 'refused', recordedAt: '2026-07-15T17:40:00.000Z' }),
      event({ id: 'a', status: 'given' }),
    ]);
    expect(state.status).toBe('refused');
    expect(state.possibleDoubleDose).toBe(false);
  });

  it('flags two devices that both gave the dose, until someone resolves it', () => {
    const events = [
      event({ id: 'a', deviceId: 'phone-a', recordedAt: '2026-07-15T17:34:00.000Z' }),
      event({ id: 'b', deviceId: 'phone-b', recordedByName: 'Jana', recordedAt: '2026-07-15T17:41:00.000Z' }),
    ];
    expect(slotState(events)).toMatchObject({
      possibleDoubleDose: true,
      givenEvents: [{ id: 'a' }, { id: 'b' }],
    });
    expect(slotState(events, new Set(['b'])).possibleDoubleDose).toBe(false);
  });

  it('does not flag a re-swipe on the same phone or an undone dose on the other', () => {
    expect(
      slotState([event({ id: 'a' }), event({ id: 'b', recordedAt: '2026-07-15T17:33:00.000Z' })])
        .possibleDoubleDose,
    ).toBe(false);
    const undone = slotState([
      event({ id: 'a', deviceId: 'phone-a' }),
      event({ id: 'b', deviceId: 'phone-a', status: 'undone', recordedAt: '2026-07-15T17:32:00.000Z' }),
      event({ id: 'c', deviceId: 'phone-b', recordedAt: '2026-07-15T17:35:00.000Z' }),
    ]);
    expect(undone.possibleDoubleDose).toBe(false);
  });

  it('undoes only its own phone’s record: a mistaken refusal over another phone’s dose (QA-MOB-2)', () => {
    const state = slotState([
      event({ id: 'a', deviceId: 'phone-jana', recordedAt: '2026-07-15T17:31:00.000Z' }),
      event({ id: 'b', deviceId: 'phone-a', status: 'refused', recordedAt: '2026-07-15T17:35:00.000Z' }),
      event({ id: 'c', deviceId: 'phone-a', status: 'undone', recordedAt: '2026-07-15T17:36:00.000Z' }),
    ]);
    expect(state).toMatchObject({ status: 'given', latest: { id: 'a' }, possibleDoubleDose: false });
    expect(state.history.map((e) => e.id)).toEqual(['a', 'b', 'c']);
    // An undo on a phone with no record of the slot changes nothing.
    expect(
      slotState([
        event({ id: 'a', deviceId: 'phone-jana' }),
        event({ id: 'b', status: 'undone', recordedAt: '2026-07-15T17:36:00.000Z' }),
      ]).status,
    ).toBe('given');
  });

  const statuses = fc.constantFrom(
    'given' as const,
    'refused' as const,
    'absent' as const,
    'skipped' as const,
    'undone' as const,
  );
  const histories = (status: fc.Arbitrary<SlotEvent['status']>) =>
    fc
      .array(fc.tuple(status, fc.constantFrom('phone-a', 'phone-b'), fc.integer({ min: 0, max: 10_000 })), {
        maxLength: 8,
      })
      .map((raw) =>
        raw.map(([status, deviceId, minute], index) =>
          event({
            id: `e${index}`,
            status,
            deviceId,
            recordedAt: new Date(Date.UTC(2026, 6, 15) + minute * 60_000).toISOString(),
          }),
        ),
      );
  const later = (minute: number) => new Date(Date.UTC(2026, 6, 16) + minute * 60_000).toISOString();

  it('without an undo, reports the latest event (property)', () => {
    fc.assert(
      fc.property(histories(statuses.filter((s) => s !== 'undone')), (events) => {
        const last = [...events]
          .sort((a, b) => a.recordedAt.localeCompare(b.recordedAt) || a.id.localeCompare(b.id))
          .at(-1);
        expect(slotState(events).status).toBe(last?.status ?? 'open');
      }),
    );
  });

  it('a record followed by its phone’s undo leaves the slot as it was (property)', () => {
    fc.assert(
      fc.property(
        histories(statuses),
        statuses.filter((s) => s !== 'undone'),
        fc.constantFrom('phone-a', 'phone-b'),
        (events, status, deviceId) => {
          const before = slotState(events);
          const after = slotState([
            ...events,
            event({ id: 'record', status, deviceId, recordedAt: later(1) }),
            event({ id: 'undo', status: 'undone', deviceId, recordedAt: later(2) }),
          ]);
          expect(after.status).toBe(before.status);
          expect(after.latest).toEqual(before.latest);
          expect(after.possibleDoubleDose).toBe(before.possibleDoubleDose);
        },
      ),
      { numRuns: 500 },
    );
  });
});

describe('todayRounds and reminders (M3.2, M3.3)', () => {
  const window = {
    from: new Date('2026-07-15T00:00:00Z'),
    to: new Date('2026-07-16T00:00:00Z'),
    timeZone: PRAGUE,
  };
  const rounds = groupIntoRounds(
    expandSlots(
      [plan(), plan({ id: 'plan-2', childId: 'child-2', scheduleTimes: ['07:30', '12:00'] })],
      window,
    ),
  );

  it('orders overdue, current, upcoming and finished rounds', () => {
    const states = new Map([
      [slotKey({ planId: 'plan-2', slotAt: '2026-07-15T10:00:00.000Z' }), slotState([event({})])],
    ]);
    const view = todayRounds(rounds, states, new Date('2026-07-15T09:45:00Z'));
    expect(view.map((r) => [r.round.time, r.phase, `${r.done}/${r.total}`])).toEqual([
      ['07:30', 'overdue', '0/2'],
      ['19:30', 'upcoming', '0/1'],
      ['12:00', 'done', '1/1'],
    ]);
    expect(todayRounds(rounds, new Map(), new Date('2026-07-15T05:10:00Z'))[0]?.phase).toBe('current');
  });

  it('schedules at most 48 rounds, then a safety net, and never names a child', () => {
    // Two plans, on the hour and at half past: 96 rounds fall inside the 48-hour window,
    // so the cap, not the window, decides how many are scheduled.
    const hours = Array.from({ length: 24 }, (_, h) => String(h).padStart(2, '0'));
    const many = groupIntoRounds(
      expandSlots(
        [
          plan({ scheduleTimes: hours.map((h) => `${h}:00`) }),
          plan({ id: 'plan-2', childId: 'child-2', scheduleTimes: hours.map((h) => `${h}:30`) }),
        ],
        {
          from: new Date('2026-07-15T00:00:00Z'),
          to: new Date('2026-07-18T00:00:00Z'),
          timeZone: PRAGUE,
        },
      ),
    );
    expect(many.length).toBeGreaterThanOrEqual(140);
    const reminders = plannedReminders({
      campId: 'c',
      rounds: many,
      states: new Map(),
      now: new Date('2026-07-15T00:00:00Z'),
      intervalMin: 60,
    });
    expect(reminders.filter((r) => r.kind === 'round')).toHaveLength(MAX_ROUND_REMINDERS);
    const safety = reminders.find((r) => r.kind === 'safety');
    const lastRound = reminders.filter((r) => r.kind === 'round').at(-1);
    expect(Date.parse(lastRound?.at ?? '') - Date.parse(safety?.at ?? '')).toBe(2 * 3_600_000);
    for (const r of reminders) expect(`${r.title} ${r.body}`).not.toMatch(/child|Tomáš|Novák|Zyrtec/);
  });

  it('drops recorded rounds, counts open doses and reminds again after "not here"', () => {
    const now = new Date('2026-07-15T05:00:00Z');
    const absent = slotState([event({ status: 'absent', recordedAt: '2026-07-15T05:35:00.000Z' })]);
    const states = new Map([
      [slotKey({ planId: 'plan-1', slotAt: '2026-07-15T05:30:00.000Z' }), absent],
      [slotKey({ planId: 'plan-2', slotAt: '2026-07-15T10:00:00.000Z' }), slotState([event({})])],
    ]);
    const reminders = plannedReminders({ campId: 'c', rounds, states, now, intervalMin: 30 });
    expect(reminders.map((r) => [r.id, r.at, r.body])).toEqual([
      ['round:c:2026-07-15T05:30:00.000Z', '2026-07-15T05:30:00.000Z', 'Léky pro 1 dítě'],
      ['round:c:2026-07-15T17:30:00.000Z', '2026-07-15T17:30:00.000Z', 'Léky pro 1 dítě'],
      ['again:c:plan-1@2026-07-15T05:30:00.000Z', '2026-07-15T06:05:00.000Z', expect.any(String)],
      ['safety:c', expect.any(String), expect.any(String)],
    ]);
    const longer = plannedReminders({ campId: 'c', rounds, states, now, intervalMin: 120 });
    expect(longer.find((r) => r.kind === 'again')?.at).toBe('2026-07-15T07:35:00.000Z');
  });
});

describe('slotStates', () => {
  it('groups events by slot and ignores as-needed doses', () => {
    const states = slotStates([
      { ...event({ id: 'a' }), planId: 'p', slotAt: '2026-07-15T17:30:00.000Z' },
      {
        ...event({ id: 'b', status: 'refused', recordedAt: '2026-07-15T17:50:00.000Z' }),
        planId: 'p',
        slotAt: '2026-07-15T17:30:00.000Z',
      },
      { ...event({ id: 'c' }), planId: 'p', slotAt: null },
    ]);
    expect([...states.keys()]).toEqual([slotKey({ planId: 'p', slotAt: '2026-07-15T17:30:00.000Z' })]);
    expect(states.get('p@2026-07-15T17:30:00.000Z')?.status).toBe('refused');
  });
});
