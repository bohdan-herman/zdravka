import { describe, expect, it } from '@jest/globals';
import type { DiaryRow } from '../diary/entry-rows';
import { timelineItems, type DoseRow } from './timeline';

const camp = { timezone: 'Europe/Prague', endsOn: '2026-07-25' };

const entry = (overrides: Partial<DiaryRow>): DiaryRow => ({
  id: 'e1',
  campId: 'c',
  childId: 'x',
  kind: 'injury',
  occurredAt: '2026-07-15T12:20:00.000Z',
  summary: 'odřené pravé koleno',
  details: null,
  bodyView: null,
  bodyX: null,
  bodyY: null,
  bodyRegion: null,
  data: '{"treatment":null}',
  supersedesId: null,
  followUpOfId: null,
  resolvesDoseEventId: null,
  parentVisible: true,
  recordedAt: '2026-07-15T12:20:00.000Z',
  recordedById: null,
  recordedByName: 'Tereza',
  deviceId: 'd',
  receivedAt: null,
  ...overrides,
});

const dose = (overrides: Partial<DoseRow>): DoseRow => ({
  id: 'd1',
  campId: 'c',
  childId: 'x',
  planId: 'p',
  slotAt: '2026-07-15T17:30:00.000Z',
  status: 'given',
  note: null,
  recordedAt: '2026-07-15T17:32:00.000Z',
  recordedById: null,
  recordedByName: 'Jana',
  deviceId: 'd',
  receivedAt: '2026-07-15T17:33:00.000Z',
  ...overrides,
});

describe('child timeline (A8, M4.4)', () => {
  it('lists entries and doses newest first in camp days, keeping corrected entries', () => {
    const items = timelineItems({
      entries: [
        entry({}),
        entry({
          id: 'e2',
          summary: 'odřený pravý loket',
          supersedesId: 'e1',
          occurredAt: '2026-07-15T12:26:00.000Z',
          recordedAt: '2026-07-15T12:26:00.000Z',
        }),
      ],
      doses: [dose({}), dose({ id: 'd0', status: 'absent', recordedAt: '2026-07-15T17:31:00.000Z' })],
      plans: [{ id: 'p', drugName: 'Zyrtec', doseText: '10 mg' }],
      pendingIds: new Set(['e2']),
      camp,
      today: '2026-07-17',
    });
    expect(items.map((item) => (item.type === 'day' ? item.title : `${item.time} ${item.title}`))).toEqual([
      'Středa 15. 7.',
      '19:32 Podáno · Zyrtec 10 mg',
      '14:26 Úraz · odřený pravý loket',
      '14:20 Úraz · odřené pravé koleno',
    ]);
    const original = items[3];
    expect(original).toMatchObject({ correctedAt: '14:26', correctAs: null });
    expect(items[2]).toMatchObject({ correctAs: 'injury', lines: ['Tereza · čeká na odeslání'] });
  });

  it('drops a dose that was undone', () => {
    const items = timelineItems({
      entries: [],
      doses: [dose({}), dose({ id: 'd2', status: 'undone', recordedAt: '2026-07-15T17:40:00.000Z' })],
      plans: [],
      pendingIds: new Set(),
      camp,
      today: '2026-07-15',
    });
    expect(items).toEqual([]);
  });
});
