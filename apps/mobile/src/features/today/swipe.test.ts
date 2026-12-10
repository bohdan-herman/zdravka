import { describe, expect, it } from '@jest/globals';
import { panelSide, swipeOutcome, swipeZone, zoneHaptic } from './swipe';

describe('dose row swipe (03 § Dose row)', () => {
  it('arms panels at 28 % and 62 %', () => {
    expect(swipeZone(100, 400)).toBe(0);
    expect(swipeZone(112, 400)).toBe(1);
    expect(swipeZone(-112, 400)).toBe(-1);
    expect(swipeZone(-248, 400)).toBe(-2);
  });

  it('commits past a threshold or on a fast fling past 15 %', () => {
    expect(swipeOutcome(120, 0, 400)).toBe('given');
    expect(swipeOutcome(-120, 0, 400)).toBe('refused');
    expect(swipeOutcome(-260, 0, 400)).toBe('absent');
    expect(swipeOutcome(70, 900, 400)).toBe('given');
    expect(swipeOutcome(-70, -900, 400)).toBe('refused');
  });

  it('springs back on a slow short drag or a fling the other way', () => {
    expect(swipeOutcome(70, 300, 400)).toBeNull();
    expect(swipeOutcome(70, -900, 400)).toBeNull();
    expect(swipeOutcome(40, 2000, 400)).toBeNull();
  });

  it('names the haptic for each zone change (05 § 4, design MJ-5)', () => {
    expect(zoneHaptic(0, 1)).toBe('arm');
    expect(zoneHaptic(0, -1)).toBe('arm');
    expect(zoneHaptic(-1, -2)).toBe('armSecond');
    expect(zoneHaptic(-2, -1)).toBe('disarm');
    expect(zoneHaptic(1, 0)).toBe('disarm');
    expect(zoneHaptic(-1, -1)).toBeNull();
  });

  it('shows a panel only while armed when motion is reduced (design MJ-4)', () => {
    expect(panelSide(40, 400, false)).toBe('leading');
    expect(panelSide(40, 400, true)).toBeNull();
    expect(panelSide(120, 400, true)).toBe('leading');
    expect(panelSide(-120, 400, true)).toBe('trailing');
    expect(panelSide(-260, 400, true)).toBe('trailing');
    expect(panelSide(0, 400, false)).toBeNull();
  });
});
