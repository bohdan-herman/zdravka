import { afterEach, beforeEach, describe, expect, it, jest } from '@jest/globals';
import { renderHook } from '@testing-library/react-native';
import { slotKey } from '@zdravka/domain';
import type { LocalCamp } from '../../local-db/camps-repo';
import type { LocalDb } from '../../local-db/open-database';
import {
  openTestDatabase,
  seedCamp,
  seedChild,
  seedDose,
  seedEntry,
  seedPlan,
  type SeedPlan,
  nth,
  type TestDatabase,
} from '../../test/local-db';
import { recordDose } from './dose-repo';
import { useDueChecks } from './useDueChecks';
import { useTodayData } from './useTodayData';

/**
 * QA (docs/qa/crud-and-filters.md): *Dnes* (A1) from the real local database —
 * rounds, slot states, undo, *není tu*, double doses, departed children and
 * tick checks — through the screen's own hooks.
 */

let mockDb: LocalDb;
jest.mock('../../local-db/database-context', () => ({ useDatabase: () => ({ database: { db: mockDb } }) }));
jest.mock('drizzle-orm/expo-sqlite', () =>
  jest.requireActual<{ liveQueryModule: () => object }>('../../test/live-query').liveQueryModule(),
);
jest.mock('expo-crypto', () =>
  jest.requireActual<{ cryptoModule: () => object }>('../../test/live-query').cryptoModule(),
);

/** Wednesday 15 July 2026 in Prague (UTC+2). */
const at = (local: string) => new Date(`2026-07-15T${local}:00+02:00`);
const slot = (date: string, time: string) => new Date(`${date}T${time}:00+02:00`).toISOString();

let test: TestDatabase;
let camp: LocalCamp;

beforeEach(async () => {
  test = await openTestDatabase();
  mockDb = test.db;
  camp = seedCamp(test.db);
});
afterEach(() => {
  jest.useRealTimers();
  test.close();
});

async function today(now: Date) {
  jest.useFakeTimers({ now });
  const { result } = await renderHook(() => useTodayData(camp));
  return result.current;
}

function plan(childId: string, times: string[], overrides: Partial<Omit<SeedPlan, 'scheduleTimes'>> = {}) {
  return seedPlan(test.db, camp.id, childId, { scheduleTimes: times, ...overrides });
}

function record(
  p: { id: string; childId: string },
  slotAt: string,
  status: 'given' | 'refused' | 'absent' | 'skipped' | 'undone',
  now: Date,
) {
  return recordDose(
    test.db,
    { campId: camp.id, childId: p.childId, planId: p.id, slotAt, status, note: null },
    now,
  );
}

describe('QA Dnes — rounds (A1 round selection)', () => {
  it('no plans: no rounds, hasPlans false (first-run empty)', async () => {
    seedChild(test.db, camp.id);
    const data = await today(at('07:45'));
    expect(data.rounds).toEqual([]);
    expect(data.hasPlans).toBe(false);
    expect(data.alerts).toEqual([]);
  });

  it('groups today’s slots into rounds: current first, later rounds by time; PRN has no slot', async () => {
    const a = seedChild(test.db, camp.id, { firstName: 'Anička' });
    const b = seedChild(test.db, camp.id, { firstName: 'Matyáš' });
    const c = seedChild(test.db, camp.id, { firstName: 'Sofie' });
    plan(a.id, ['07:30', '19:30']);
    plan(b.id, ['07:30']);
    plan(c.id, ['12:00']);
    plan(c.id, [], { asNeeded: true });
    const data = await today(at('07:45'));
    expect(data.rounds.map((r) => [r.round.time, r.round.name, r.phase, r.done, r.total])).toEqual([
      ['07:30', 'Ranní léky', 'current', 0, 2],
      ['12:00', 'Polední léky', 'upcoming', 0, 1],
      ['19:30', 'Večerní léky', 'upcoming', 0, 1],
    ]);
    expect(data.hasPlans).toBe(true);
    expect(data.nextRound).toMatchObject({ time: '07:30', date: '2026-07-16' });
    expect(data.nextRound?.slots).toHaveLength(2);
  });

  it('a round > 30 min late with open doses is overdue and listed before the current one', async () => {
    const a = seedChild(test.db, camp.id);
    plan(a.id, ['07:30', '08:30']);
    const data = await today(at('08:15'));
    expect(data.rounds.map((r) => [r.round.time, r.phase])).toEqual([
      ['07:30', 'overdue'],
      ['08:30', 'current'],
    ]);
  });

  it('only one round is current; a finished round goes to the end as done', async () => {
    const a = seedChild(test.db, camp.id);
    const p = plan(a.id, ['07:30', '07:45', '12:00']);
    record(p, slot('2026-07-15', '07:30'), 'given', at('07:31'));
    const data = await today(at('07:40'));
    expect(data.rounds.map((r) => [r.round.time, r.phase, `${r.done}/${r.total}`])).toEqual([
      ['07:45', 'current', '0/1'],
      ['12:00', 'upcoming', '0/1'],
      ['07:30', 'done', '1/1'],
    ]);
  });

  it('a plan outside its dates or discontinued earlier gives no slot today', async () => {
    const a = seedChild(test.db, camp.id);
    plan(a.id, ['07:30'], { startsOn: '2026-07-16' });
    plan(a.id, ['07:30'], { endsOn: '2026-07-14' });
    plan(a.id, ['07:30'], { discontinuedAt: '2026-07-15T05:00:00.000Z' }); // 07:00 local
    plan(a.id, ['07:30'], { discontinuedAt: '2026-07-15T06:00:00.000Z' }); // 08:00 local: keeps 07:30
    const data = await today(at('07:40'));
    expect(data.rounds).toHaveLength(1);
    expect(data.rounds[0]?.total).toBe(1);
  });

  it('a child who left keeps earlier slots and drops later ones (rounds exclude them)', async () => {
    const stays = seedChild(test.db, camp.id, { firstName: 'Zůstává' });
    const left = seedChild(test.db, camp.id, {
      firstName: 'Odjel',
      departedAt: '2026-07-15T08:00:00.000Z', // 10:00 local
    });
    plan(stays.id, ['07:30', '19:30']);
    plan(left.id, ['07:30', '19:30']);
    const data = await today(at('07:40'));
    const byTime = Object.fromEntries(
      data.rounds.map((r) => [r.round.time, r.round.slots.map((s) => s.childId)]),
    );
    expect(byTime['07:30']).toEqual(expect.arrayContaining([stays.id, left.id]));
    expect(byTime['19:30']).toEqual([stays.id]);
    expect(data.nextRound?.slots.map((s) => s.childId)).toEqual([stays.id]);
  });

  it('a 00:30 round belongs to its own date (midnight edge)', async () => {
    const a = seedChild(test.db, camp.id);
    plan(a.id, ['00:30']);
    const data = await today(at('00:10'));
    expect(data.rounds.map((r) => [r.round.date, r.round.time, r.round.name])).toEqual([
      ['2026-07-15', '00:30', 'Noční léky'],
    ]);
  });
});

describe('QA Dnes — slot states and their counts', () => {
  it('given / refused / skipped are done; open and *není tu* stay outstanding', async () => {
    const kids = ['A', 'B', 'C', 'D', 'E'].map((n) => seedChild(test.db, camp.id, { firstName: n }));
    const plans = kids.map((k) => plan(k.id, ['07:30']));
    const s = slot('2026-07-15', '07:30');
    record(nth(plans, 0), s, 'given', at('07:31'));
    record(nth(plans, 1), s, 'refused', at('07:31'));
    record(nth(plans, 2), s, 'skipped', at('07:31'));
    record(nth(plans, 3), s, 'absent', at('07:31'));
    const data = await today(at('07:40'));
    const status = plans.map((p) => data.states.get(slotKey({ planId: p.id, slotAt: s }))?.status ?? 'open');
    expect(status).toEqual(['given', 'refused', 'skipped', 'absent', 'open']);
    expect(data.rounds[0]).toMatchObject({ phase: 'current', done: 3, total: 5 });
    // Every dose recorded here waits in the outbox (clock before the time).
    expect(data.pendingDoseIds.size).toBe(4);
  });

  it('undo (an *undone* record) reopens the slot; the history keeps both records', async () => {
    const a = seedChild(test.db, camp.id);
    const p = plan(a.id, ['07:30']);
    const s = slot('2026-07-15', '07:30');
    record(p, s, 'given', at('07:31'));
    record(p, s, 'undone', at('07:32'));
    const data = await today(at('07:40'));
    const state = data.states.get(slotKey({ planId: p.id, slotAt: s }));
    expect(state?.status).toBe('open');
    expect(state?.history.map((e) => e.status)).toEqual(['given', 'undone']);
    expect(data.rounds[0]).toMatchObject({ done: 0, total: 1 });
  });

  it('a later record wins (correction after the undo window): refused → given', async () => {
    const a = seedChild(test.db, camp.id);
    const p = plan(a.id, ['07:30']);
    const s = slot('2026-07-15', '07:30');
    record(p, s, 'refused', at('07:31'));
    record(p, s, 'given', at('07:50'));
    const data = await today(at('07:55'));
    expect(data.states.get(slotKey({ planId: p.id, slotAt: s }))?.status).toBe('given');
    expect(data.alerts).toEqual([]);
  });

  it('two devices both *given* → one possible-double-dose alert; a dose_review resolves it', async () => {
    const a = seedChild(test.db, camp.id);
    const p = plan(a.id, ['19:30']);
    const s = slot('2026-07-14', '19:30'); // yesterday: alerts look back one day
    const first = seedDose(test.db, p, {
      slotAt: s,
      deviceId: 'phone-tereza',
      recordedAt: '2026-07-14T17:34:00.000Z',
    });
    seedDose(test.db, p, { slotAt: s, deviceId: 'phone-jana', recordedAt: '2026-07-14T17:41:00.000Z' });
    let data = await today(at('07:40'));
    expect(data.alerts).toHaveLength(1);
    expect(data.alerts[0]?.state.givenEvents).toHaveLength(2);
    seedEntry(test.db, camp.id, a.id, {
      kind: 'dose_review',
      resolvesDoseEventId: first.id,
      data: JSON.stringify({ outcome: 'one_dose_given' }),
    });
    data = await today(at('07:41'));
    expect(data.alerts).toEqual([]);
  });

  it('three devices *given* → the alert lists all three', async () => {
    const a = seedChild(test.db, camp.id);
    const p = plan(a.id, ['07:30']);
    const s = slot('2026-07-15', '07:30');
    for (const device of ['d1', 'd2', 'd3']) seedDose(test.db, p, { slotAt: s, deviceId: device });
    const data = await today(at('07:40'));
    expect(data.alerts[0]?.state.givenEvents).toHaveLength(3);
  });

  it('a double dose two days ago is no longer an alert on Dnes', async () => {
    const a = seedChild(test.db, camp.id);
    const p = plan(a.id, ['19:30']);
    const s = slot('2026-07-13', '19:30');
    seedDose(test.db, p, { slotAt: s, deviceId: 'd1' });
    seedDose(test.db, p, { slotAt: s, deviceId: 'd2' });
    expect((await today(at('07:40'))).alerts).toEqual([]);
  });

  // QA-MOB-2: undo of a mistaken *refused* on a slot another phone already gave re-records *given*
  // from this phone (TodayScreen undo restores `previous`), so two phones "gave" → false double-dose alarm.
  it.failing(
    'undo after a mistaken refusal on a dose given on another phone raises no double-dose alert',
    async () => {
      const a = seedChild(test.db, camp.id);
      const p = plan(a.id, ['07:30']);
      const s = slot('2026-07-15', '07:30');
      // Jana's phone gave the dose; it synced here.
      seedDose(test.db, p, { slotAt: s, deviceId: 'phone-jana', recordedAt: '2026-07-15T05:32:00.000Z' });
      // Tereza swipes left by mistake (refused), then taps *Zpět* — the screen records `previous` = given.
      record(p, s, 'refused', at('07:35'));
      record(p, s, 'given', at('07:36'));
      const data = await today(at('07:40'));
      expect(data.states.get(slotKey({ planId: p.id, slotAt: s }))?.status).toBe('given');
      expect(data.alerts).toEqual([]);
    },
  );
});

describe('QA Dnes — Kontroly (tick checks day 3 / day 14)', () => {
  async function checks(todayDate: string) {
    const { result } = await renderHook(() => useDueChecks(camp, todayDate));
    return result.current.checks;
  }
  const tick = (childId: string, occurredAt: string, extra: Record<string, unknown> = {}) =>
    seedEntry(test.db, camp.id, childId, {
      kind: 'tick',
      occurredAt,
      summary: 'Klíště · levé koleno',
      bodyView: 'front',
      bodyX: 0.6,
      bodyY: 0.8,
      bodyRegion: 'knee_l',
      data: JSON.stringify({ removedWhole: true }),
      ...extra,
    });

  it('due today and overdue checks show, after-camp checks do not; follow-ups remove theirs', async () => {
    const a = seedChild(test.db, camp.id);
    const early = tick(a.id, '2026-07-10T08:00:00.000Z'); // day3 13. 7. (overdue on 15. 7.), day14 24. 7.
    tick(a.id, '2026-07-12T08:00:00.000Z'); // day3 15. 7. (today), day14 26. 7. (after the camp)
    let list = await checks('2026-07-15');
    expect(list.map((c) => [c.check, c.dueOn, c.overdue])).toEqual([
      ['day3', '2026-07-13', true],
      ['day3', '2026-07-15', false],
    ]);
    seedEntry(test.db, camp.id, a.id, {
      kind: 'follow_up',
      followUpOfId: early.id,
      data: JSON.stringify({ check: 'day3', finding: 'ok' }),
    });
    list = await checks('2026-07-15');
    expect(list.map((c) => c.dueOn)).toEqual(['2026-07-15']);
    // On 24. 7. the early tick's day-14 check is due; the later tick's day 14 (26. 7.) is after the camp.
    list = await checks('2026-07-24');
    expect(list.map((c) => [c.check, c.dueOn])).toEqual([
      ['day3', '2026-07-15'],
      ['day14', '2026-07-24'],
    ]);
  });

  it('a corrected tick: checks follow the corrected date; a follow-up on the original still counts', async () => {
    const a = seedChild(test.db, camp.id);
    const original = tick(a.id, '2026-07-10T08:00:00.000Z');
    tick(a.id, '2026-07-11T08:00:00.000Z', {
      supersedesId: original.id,
      recordedAt: '2026-07-15T12:30:00.000Z',
    });
    let list = await checks('2026-07-15');
    expect(list.map((c) => [c.tickId, c.dueOn])).toEqual([[original.id, '2026-07-14']]);
    seedEntry(test.db, camp.id, a.id, {
      kind: 'follow_up',
      followUpOfId: original.id,
      data: JSON.stringify({ check: 'day3', finding: 'redness' }),
    });
    list = await checks('2026-07-15');
    expect(list).toEqual([]);
  });

  it('no ticks: no checks', async () => {
    seedChild(test.db, camp.id);
    expect(await checks('2026-07-15')).toEqual([]);
  });
});
