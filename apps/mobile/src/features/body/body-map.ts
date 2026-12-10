import type { BodyPoint } from '@zdravka/contracts';
import { BODY_VIEWBOX, regionAt, regionCentre, regionLabel, type BodyView } from '@zdravka/domain';

/** The figure's aspect ratio (height / width). */
export const BODY_ASPECT = BODY_VIEWBOX.height / BODY_VIEWBOX.width;
/** While dragging, the pin sits this far above the finger so it stays visible (03 § Body map). */
export const DRAG_LIFT_PT = 40;
/** Arrow keys move the pin by 2 % of the figure (A5 keyboard). */
export const KEY_STEP = 0.02;

const clamp = (value: number) => Math.min(Math.max(value, 0), 1);

/** A point on a figure of `width` points → the stored point with its region. */
export function pointAt(view: BodyView, xPt: number, yPt: number, width: number): BodyPoint {
  const x = clamp(xPt / width);
  const y = clamp(yPt / (width * BODY_ASPECT));
  return { view, x, y, region: regionAt(view, x, y).code };
}

/** A point moved by a step (keyboard and accessibility increments). */
export function nudge(point: BodyPoint, dx: number, dy: number): BodyPoint {
  const x = clamp(point.x + dx);
  const y = clamp(point.y + dy);
  return { ...point, x, y, region: regionAt(point.view, x, y).code };
}

/** The pin for a region picked from the list (*Vybrat ze seznamu*). */
export function pointForRegion(view: BodyView, code: string): BodyPoint | null {
  const centre = regionCentre(view, code);
  return centre ? { view, ...centre, region: code } : null;
}

/** The figure's accessible summary: *Zepředu: levé koleno*. */
export function bodySummary(points: readonly BodyPoint[]): string {
  if (points.length === 0) return 'Postava, bez označeného místa';
  return points
    .map((point) => `${point.view === 'front' ? 'Zepředu' : 'Zezadu'}: ${regionLabel(point.region)}`)
    .join(', ');
}
