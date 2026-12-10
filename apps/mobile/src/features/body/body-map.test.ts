import { describe, expect, it } from '@jest/globals';
import { bodySummary, nudge, pointAt, pointForRegion } from './body-map';

describe('body map geometry (M4.2)', () => {
  it('maps points on the figure to regions from the child’s side', () => {
    // 200 pt wide figure: viewBox units equal points.
    expect(pointAt('front', 123, 320, 200)).toEqual({
      view: 'front',
      x: 0.615,
      y: 320 / 430,
      region: 'knee_l',
    });
    expect(pointAt('front', -20, 900, 200)).toMatchObject({ x: 0, y: 1 });
  });

  it('moves by keyboard steps and picks regions from the list', () => {
    const knee = pointForRegion('front', 'knee_l');
    if (!knee) throw new Error('no knee');
    expect(nudge(knee, 0, -0.3).region).not.toBe('knee_l');
    expect(pointForRegion('front', 'popliteal_l')).toBeNull();
  });

  it('summarises pins for screen readers', () => {
    expect(bodySummary([])).toBe('Postava, bez označeného místa');
    expect(bodySummary([{ view: 'back', x: 0.5, y: 0.3, region: 'back_upper' }])).toBe(
      'Zezadu: horní část zad',
    );
  });
});
