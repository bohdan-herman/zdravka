'use client';

import { useEffect, useRef, type PointerEvent } from 'react';
import { Button } from '../../ui/form.tsx';
import { drawStrokes, type Stroke } from './signature.ts';

/**
 * 03 § Signature pad: `touch-action: none` on the canvas only, pointer
 * events (finger, pen, mouse), smoothed strokes in the text colour.
 */
export function SignaturePad({
  strokes,
  onChange,
  invalid,
  describedBy,
}: {
  strokes: readonly Stroke[];
  onChange: (strokes: Stroke[], size: { width: number; height: number }) => void;
  invalid: boolean;
  describedBy?: string | undefined;
}) {
  const canvas = useRef<HTMLCanvasElement>(null);
  const drawing = useRef<Stroke | null>(null);

  useEffect(() => {
    const element = canvas.current;
    const context = element?.getContext('2d');
    if (!element || !context) return;
    const ratio = window.devicePixelRatio || 1;
    const { width, height } = element.getBoundingClientRect();
    element.width = Math.round(width * ratio);
    element.height = Math.round(height * ratio);
    context.setTransform(ratio, 0, 0, ratio, 0, 0);
    context.clearRect(0, 0, width, height);
    drawStrokes(context, strokes, getComputedStyle(element).color);
  }, [strokes]);

  const point = (event: PointerEvent<HTMLCanvasElement>) => {
    const rect = event.currentTarget.getBoundingClientRect();
    return { x: event.clientX - rect.left, y: event.clientY - rect.top };
  };
  const size = () => {
    const rect = canvas.current?.getBoundingClientRect();
    return { width: rect?.width ?? 0, height: rect?.height ?? 0 };
  };

  return (
    <div className="relative">
      <canvas
        ref={canvas}
        role="img"
        aria-label="Pole pro podpis prstem"
        aria-describedby={describedBy}
        className={`block h-42 w-full touch-none rounded-md border-[1.5px] bg-raised text-fg landscape:max-sm:h-[60vh] ${invalid ? 'border-danger' : 'border-border-strong'}`}
        onPointerDown={(event) => {
          event.currentTarget.setPointerCapture(event.pointerId);
          drawing.current = [point(event)];
          onChange([...strokes, drawing.current], size());
        }}
        onPointerMove={(event) => {
          if (!drawing.current) return;
          drawing.current = [...drawing.current, point(event)];
          onChange([...strokes.slice(0, -1), drawing.current], size());
        }}
        onPointerUp={() => {
          drawing.current = null;
        }}
        onPointerCancel={() => {
          drawing.current = null;
        }}
      />
      <span
        aria-hidden
        className="pointer-events-none absolute bottom-8 left-4 right-4 border-b border-dashed border-border-strong text-fg-tertiary"
      >
        ×
      </span>
      <Button
        variant="ghost"
        size="sm"
        className="absolute top-1 right-1"
        onClick={() => onChange([], size())}
        disabled={strokes.length === 0}
      >
        Smazat
      </Button>
    </div>
  );
}
