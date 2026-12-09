import { describe, expect, it } from '@jest/globals';
import { swipeOutcome, swipeZone } from './swipe';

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
});
