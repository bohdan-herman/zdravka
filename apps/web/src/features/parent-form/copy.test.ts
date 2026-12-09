import { describe, expect, it } from 'vitest';
import { campRange, longDate } from './copy.ts';

describe('parent form dates (cs-CZ)', () => {
  it('formats the camp range like the design', () => {
    expect(campRange('2026-07-12', '2026-07-25')).toBe('12.–25. 7.');
    expect(campRange('2026-07-28', '2026-08-08')).toBe('28. 7. – 8. 8.');
    expect(longDate('2026-07-12')).toBe('Neděle 12. 7. 2026');
  });
});
