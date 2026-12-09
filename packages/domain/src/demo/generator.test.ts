import { describe, expect, it } from 'vitest';
import { BodyPoint, DiaryEntryKind, FollowUpData, InjuryData, TickData } from '@zdravka/contracts';
import { addDays } from '../rounds/zoned.ts';
import { DEMO_CHILDREN, generateDemoCamp } from './generator.ts';

function counterIds() {
  let n = 0;
  return () => `0193a000-0000-7000-8000-${String(++n).padStart(12, '0')}`;
}

const demo = (seed = 7) =>
  generateDemoCamp({ today: '2026-07-17', timeZone: 'Europe/Prague', seed, newId: counterIds() });

describe('demo camp generator (M7.1, US-23)', () => {
  it('is deterministic for a seed and differs between seeds', () => {
    expect(demo()).toEqual(demo());
    expect(demo(8).children.map((c) => c.lastName)).not.toEqual(demo(7).children.map((c) => c.lastName));
  });

  it('puts today on day 6 of a 14-day camp with 46 children', () => {
    const camp = demo();
    expect(camp.camp.startsOn).toBe('2026-07-12');
    expect(camp.camp.endsOn).toBe('2026-07-25');
    expect(camp.children).toHaveLength(DEMO_CHILDREN);
    expect(camp.children[0]?.firstName).toBe('Tomáš');
    expect(camp.children[1]?.firstName).toBe('Anička');
  });

  it('has a 07:30 round for exactly three children today', () => {
    const morning = demo().plans.filter((plan) => plan.scheduleTimes.includes('07:30'));
    expect(new Set(morning.map((plan) => plan.childId)).size).toBe(3);
  });

  it('records doses only before today, one refusal for Tomáš', () => {
    const camp = demo();
    const todayStart = new Date('2026-07-16T22:00:00Z').getTime(); // 17. 7. 00:00 in Prague
    expect(camp.doses.every((dose) => new Date(dose.slotAt).getTime() < todayStart)).toBe(true);
    expect(camp.doses.filter((dose) => dose.status === 'refused')).toHaveLength(1);
  });

  it('writes entries the shared contracts accept, never in the future', () => {
    const camp = demo();
    const ids = new Set(camp.entries.map((e) => e.id));
    for (const entry of camp.entries) {
      expect(DiaryEntryKind.safeParse(entry.kind).success).toBe(true);
      expect(entry.occurredAt < `${addDays('2026-07-17', 0)}T00:00:00Z`).toBe(true);
      if (entry.body) expect(BodyPoint.safeParse(entry.body).success).toBe(true);
      if (entry.kind === 'tick') expect(TickData.safeParse(entry.data).success).toBe(true);
      if (entry.kind === 'injury') expect(InjuryData.safeParse(entry.data).success).toBe(true);
      if (entry.kind === 'follow_up') {
        expect(FollowUpData.safeParse(entry.data).success).toBe(true);
        expect(entry.followUpOfId && ids.has(entry.followUpOfId)).toBe(true);
      }
    }
    expect(camp.entries.filter((e) => e.kind === 'tick')).toHaveLength(12);
  });

  it('starts tomorrow with no history for the web demo', () => {
    const camp = generateDemoCamp({
      today: '2026-07-11',
      timeZone: 'Europe/Prague',
      seed: 1,
      day: 0,
      newId: counterIds(),
    });
    expect(camp.camp.startsOn).toBe('2026-07-12');
    expect(camp.doses).toEqual([]);
    expect(camp.entries).toEqual([]);
  });
});
