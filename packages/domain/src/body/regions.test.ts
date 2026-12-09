import { describe, expect, it } from 'vitest';
import { REGIONS, regionAt, regionCentre, regionLabel, regionsOf, searchRegions } from './regions.ts';

describe('body regions (M4.2)', () => {
  it("names laterality from the child's side on both views", () => {
    // Front: the viewer's left half is the child's right.
    expect(regionAt('front', 77 / 200, 320 / 430).label).toBe('pravé koleno');
    expect(regionAt('front', 123 / 200, 320 / 430).label).toBe('levé koleno');
    // Back: the viewer's left half is the child's left.
    expect(regionAt('back', 77 / 200, 320 / 430).label).toBe('levá podkolenní jamka');
    expect(regionAt('back', 123 / 200, 320 / 430).label).toBe('pravá podkolenní jamka');
  });

  it('takes the nearest centre at a boundary', () => {
    expect(regionAt('front', 0.39, 0.72).code).toBe('knee_r');
    expect(regionAt('front', 0.5, 0.08).code).toBe('head');
  });

  it('round-trips every region through its centre', () => {
    for (const region of REGIONS) {
      const centre = regionCentre(region.view, region.code);
      if (!centre) throw new Error(region.code);
      expect(regionAt(region.view, centre.x, centre.y).code).toBe(region.code);
    }
  });

  it('lists and searches regions without diacritics', () => {
    expect(regionsOf('front')[0]?.label).toBe('hlava');
    expect(searchRegions('back', 'zada').map((r) => r.label)).toEqual(['horní část zad', 'dolní část zad']);
    expect(searchRegions('front', 'xyz')).toEqual([]);
    expect(regionLabel('armpit_l')).toBe('levé podpaží');
  });
});
