import { describe, expect, it, jest } from '@jest/globals';
import type { LocalCamp } from '../../local-db/camps-repo';
import type { DiaryRow } from '../diary/entry-rows';
import { checkItems } from './useDueChecks';

jest.mock('../../local-db/database-context', () => ({ useDatabase: jest.fn() }));

const camp = { id: 'c', timezone: 'Europe/Prague', endsOn: '2026-07-25' } as LocalCamp;

function row(overrides: Partial<DiaryRow>): DiaryRow {
  return {
    id: 'a',
    campId: 'c',
    childId: 'x',
    kind: 'tick',
    occurredAt: '2026-07-17T05:44:00.000Z',
    summary: 'Klíště',
    details: null,
    bodyView: 'front',
    bodyX: 0.6,
    bodyY: 0.7,
    bodyRegion: 'knee_l',
    data: '{"removedWhole":true,"removedAt":null}',
    supersedesId: null,
    followUpOfId: null,
    resolvesDoseEventId: null,
    parentVisible: true,
    recordedAt: '2026-07-17T05:44:00.000Z',
    recordedById: null,
    recordedByName: 'Tereza',
    deviceId: 'd',
    receivedAt: null,
    ...overrides,
  };
}

describe('Kontroly on Dnes (A1, M4.3)', () => {
  it('shows the day-3 check on its day and keeps it as overdue until done', () => {
    expect(checkItems([row({})], camp, '2026-07-19')).toEqual([]);
    expect(checkItems([row({})], camp, '2026-07-20')).toEqual([
      expect.objectContaining({ tickId: 'a', check: 'day3', region: 'levé koleno', overdue: false }),
    ]);
    expect(checkItems([row({})], camp, '2026-07-22')[0]?.overdue).toBe(true);
  });

  it('names the corrected place and hides checks after the camp', () => {
    const corrected = row({
      id: 'b',
      supersedesId: 'a',
      bodyRegion: 'armpit_r',
      recordedAt: '2026-07-17T06:00:00.000Z',
    });
    const items = checkItems([row({}), corrected], camp, '2026-07-31');
    expect(items).toEqual([expect.objectContaining({ tickId: 'a', check: 'day3', region: 'pravé podpaží' })]);
  });
});
