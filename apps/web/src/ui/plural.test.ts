import { describe, expect, it } from 'vitest';
import { countOf, plural } from './plural.ts';

const UDAJ = { one: 'údaj', few: 'údaje', other: 'údajů' };

describe('Czech plurals (mi-W4)', () => {
  it('picks one, few and other like Intl.PluralRules cs', () => {
    expect(plural(1, UDAJ)).toBe('údaj');
    expect(plural(2, UDAJ)).toBe('údaje');
    expect(plural(4, UDAJ)).toBe('údaje');
    expect(plural(5, UDAJ)).toBe('údajů');
    expect(plural(0, UDAJ)).toBe('údajů');
    expect(plural(12, UDAJ)).toBe('údajů');
  });

  it('joins the number with a no-break space', () => {
    expect(countOf(5, UDAJ)).toBe('5\u00a0údajů');
  });
});
