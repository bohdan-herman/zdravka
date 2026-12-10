import { describe, expect, it } from '@jest/globals';
import { reportCounts } from './report-stats';

describe('publish reports (A14)', () => {
  it('counts children with ticks and follow-ups parents will see', () => {
    expect(
      reportCounts(
        [{ id: 'a' }, { id: 'b' }],
        [
          { childId: 'a', kind: 'tick', parentVisible: true },
          { childId: 'a', kind: 'tick', parentVisible: true },
          { childId: 'b', kind: 'tick', parentVisible: false },
          { childId: 'b', kind: 'follow_up', parentVisible: true },
        ],
      ),
    ).toEqual({ reports: 2, withTick: 1, withFollowUp: 1 });
  });
});
