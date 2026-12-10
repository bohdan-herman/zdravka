import { describe, expect, it } from '@jest/globals';
import { mayPrefetch, prefetchPlan } from './prefetch';

const doc = (id: string, byteSize: number, createdAt: string, status = 'stored') => ({
  id,
  status,
  deletedAt: null,
  byteSize,
  createdAt,
});

describe('document prefetch (M6.3)', () => {
  it('takes stored, missing documents newest first within the cap', () => {
    const plan = prefetchPlan(
      [
        doc('a', 60, '2026-07-12'),
        doc('b', 50, '2026-07-13'),
        doc('c', 10, '2026-07-11'),
        doc('d', 5, '2026-07-14', 'pending_upload'),
      ],
      new Map([['x', 30]]),
      100,
    );
    expect(plan).toEqual(['b', 'c']);
  });

  it('runs on Wi-Fi or on request, and never for leaders', () => {
    expect(mayPrefetch({ role: 'medic', wifi: true, requested: false })).toBe(true);
    expect(mayPrefetch({ role: 'medic', wifi: false, requested: false })).toBe(false);
    expect(mayPrefetch({ role: 'medic', wifi: false, requested: true })).toBe(true);
    expect(mayPrefetch({ role: 'leader', wifi: true, requested: true })).toBe(false);
  });
});
