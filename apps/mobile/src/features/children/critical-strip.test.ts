import { describe, expect, it } from '@jest/globals';
import { criticalStripParts, stripStuck } from './critical-strip';

describe('sticky critical strip (A8, MJ-16)', () => {
  it('puts the allergy first, then each active medicine', () => {
    expect(
      criticalStripParts('arašídy', [
        { drugName: 'Zyrtec', asNeeded: false, scheduleTimes: ['19:30'] },
        { drugName: 'EpiPen', asNeeded: true, scheduleTimes: [] },
      ]),
    ).toEqual({ allergy: 'arašídy', medicines: 'Zyrtec 19:30 · EpiPen při potřebě' });
  });

  it('says there is no allergy rather than leaving it out', () => {
    expect(criticalStripParts('', [])).toEqual({ allergy: 'bez alergií', medicines: null });
  });

  it('sticks only after the strip has scrolled away', () => {
    expect(stripStuck(100, 0)).toBe(false);
    expect(stripStuck(300, 320)).toBe(false);
    expect(stripStuck(321, 320)).toBe(true);
  });
});
