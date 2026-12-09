/** 03 § Dose row: thresholds as fractions of the row width, and the fling rule. */
export const SWIPE_COMMIT = 0.28;
export const SWIPE_LONG = 0.62;
export const FLING_MIN = 0.15;
export const FLING_VELOCITY = 800;

export type SwipeOutcome = 'given' | 'refused' | 'absent';
/** Which panel is armed while dragging: 0 none, 1 given, -1 refused, -2 not here. */
export type SwipeZone = 0 | 1 | -1 | -2;

export function swipeZone(dx: number, width: number): SwipeZone {
  'worklet';
  if (width <= 0) return 0;
  const fraction = dx / width;
  if (fraction >= SWIPE_COMMIT) return 1;
  if (fraction <= -SWIPE_LONG) return -2;
  if (fraction <= -SWIPE_COMMIT) return -1;
  return 0;
}

/**
 * What a release records: past a threshold, or a fast fling (> 800 pt/s)
 * in the same direction past 15 %. A long swipe left (≥ 62 %) is *Není tu*.
 */
export function swipeOutcome(dx: number, velocityX: number, width: number): SwipeOutcome | null {
  'worklet';
  const zone = swipeZone(dx, width);
  if (zone === 1) return 'given';
  if (zone === -2) return 'absent';
  if (zone === -1) return 'refused';
  if (width <= 0) return null;
  const fraction = dx / width;
  if (fraction >= FLING_MIN && velocityX > FLING_VELOCITY) return 'given';
  if (fraction <= -FLING_MIN && velocityX < -FLING_VELOCITY) return 'refused';
  return null;
}

/**
 * The haptic for a change of armed zone (05 § 4): crossing the commit
 * threshold arms, the long-swipe threshold arms the second action, and
 * dropping back below either disarms.
 */
export function zoneHaptic(from: SwipeZone, to: SwipeZone): 'arm' | 'armSecond' | 'disarm' | null {
  if (from === to) return null;
  if (to === -2) return 'armSecond';
  if (to === 0 || (from === -2 && to === -1)) return 'disarm';
  return 'arm';
}

/**
 * Which panel shows (03 § Dose row): while sliding, the side the face moved
 * to; with reduced motion the face never moves, so the panel appears under
 * the finger only once a zone is armed (MJ-4).
 */
export function panelSide(dx: number, width: number, reducedMotion: boolean): 'leading' | 'trailing' | null {
  'worklet';
  if (reducedMotion) {
    const zone = swipeZone(dx, width);
    return zone === 1 ? 'leading' : zone < 0 ? 'trailing' : null;
  }
  return dx > 0 ? 'leading' : dx < 0 ? 'trailing' : null;
}
