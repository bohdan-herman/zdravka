/** Signature pad rules (03 § Signature pad): at least 2 strokes and 40 px of path. */
export type Point = { x: number; y: number };
export type Stroke = Point[];

export const MIN_STROKES = 2;
export const MIN_PATH_PX = 40;
export const STROKE_WIDTH = 2.6;

export function pathLength(strokes: readonly Stroke[]): number {
  let total = 0;
  for (const stroke of strokes) {
    for (let i = 1; i < stroke.length; i += 1) {
      const a = stroke[i - 1];
      const b = stroke[i];
      if (a && b) total += Math.hypot(b.x - a.x, b.y - a.y);
    }
  }
  return total;
}

export function signatureLongEnough(strokes: readonly Stroke[]): boolean {
  return strokes.length >= MIN_STROKES && pathLength(strokes) >= MIN_PATH_PX;
}

/** Smoothed with quadratic curves through the midpoints. */
export function drawStrokes(
  context: CanvasRenderingContext2D,
  strokes: readonly Stroke[],
  color: string,
): void {
  context.strokeStyle = color;
  context.fillStyle = color;
  context.lineWidth = STROKE_WIDTH;
  context.lineCap = 'round';
  context.lineJoin = 'round';
  for (const stroke of strokes) {
    const [first, ...rest] = stroke;
    if (!first) continue;
    context.beginPath();
    context.moveTo(first.x, first.y);
    if (rest.length === 0) {
      context.arc(first.x, first.y, STROKE_WIDTH / 2, 0, Math.PI * 2);
      context.fill();
      continue;
    }
    let previous = first;
    for (const point of rest) {
      context.quadraticCurveTo(
        previous.x,
        previous.y,
        (previous.x + point.x) / 2,
        (previous.y + point.y) / 2,
      );
      previous = point;
    }
    context.lineTo(previous.x, previous.y);
    context.stroke();
  }
}

/** Always black ink on a white PNG, whatever the theme. */
export async function signaturePng(strokes: readonly Stroke[], width: number, height: number): Promise<Blob> {
  const canvas = new OffscreenCanvas(Math.round(width), Math.round(height));
  const context = canvas.getContext('2d');
  if (!context) throw new Error('no 2d context');
  context.fillStyle = '#ffffff';
  context.fillRect(0, 0, canvas.width, canvas.height);
  drawStrokes(context as unknown as CanvasRenderingContext2D, strokes, '#000000');
  return canvas.convertToBlob({ type: 'image/png' });
}
