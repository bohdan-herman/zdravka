import { describe, expect, it } from '@jest/globals';
import type { InboxItem } from './inbox';
import { triageToast, visibleItems, withStaged } from './triage';

const item = (id: string, state: InboxItem['state']): InboxItem => ({
  id,
  childId: 'c1',
  childName: 'Tomáš Novák',
  groupName: null,
  kind: 'questionnaire',
  submittedAt: '2026-07-10T08:00:00Z',
  state,
  declaration: null,
  replacesAt: null,
});

describe('Došlé triage (04 § A11, design MJ-9)', () => {
  it('names the child in the undo toast', () => {
    expect(triageToast('accepted', 'Tomáš Novák')).toBe('Převzato · Tomáš Novák');
  });

  it('keeps a just-triaged row in Nepřečtené for 1 s, showing its new state', () => {
    const items = [item('a', 'unread'), item('b', 'unread'), item('c', 'flagged')];
    const fresh = new Map([['a', { outcome: 'accepted' as const, settled: false, failed: false }]]);
    const shown = withStaged(items, fresh);
    expect(shown[0]?.state).toBe('accepted');
    expect(visibleItems(shown, 'unread', fresh).map((i) => i.id)).toEqual(['a', 'b']);
    const settled = new Map([['a', { outcome: 'accepted' as const, settled: true, failed: false }]]);
    expect(visibleItems(withStaged(items, settled), 'unread', settled).map((i) => i.id)).toEqual(['b']);
    expect(visibleItems(withStaged(items, settled), 'flagged', settled).map((i) => i.id)).toEqual(['c']);
  });

  it('keeps a row whose write failed in Nepřečtené until the retry (design N-6)', () => {
    const items = [item('a', 'unread'), item('b', 'unread')];
    const failed = new Map([['a', { outcome: 'accepted' as const, settled: true, failed: true }]]);
    expect(visibleItems(withStaged(items, failed), 'unread', failed).map((i) => i.id)).toEqual(['a', 'b']);
  });
});
