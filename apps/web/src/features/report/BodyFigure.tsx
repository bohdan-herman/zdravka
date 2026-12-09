import type { BodyView } from '@zdravka/domain';
import { BODY_PATH, BODY_VIEWBOX } from '@zdravka/domain';
import type { NumberedEntry } from './report-view.ts';

const VIEW_LABEL: Record<BodyView, string> = { front: 'zepředu', back: 'zezadu' };

/**
 * The B3 body map: the same neutral figure as the app, numbered pins from
 * stored coordinates. Colours come from body tokens via CSS classes (no
 * inline styles under the CSP).
 */
export function BodyFigure({ view, entries }: { view: BodyView; entries: readonly NumberedEntry[] }) {
  const pins = entries.filter((entry) => entry.bodyPoint?.view === view);
  return (
    <figure className="flex flex-col items-center gap-1">
      <svg
        viewBox={`0 0 ${BODY_VIEWBOX.width} ${BODY_VIEWBOX.height}`}
        className="report-body h-auto w-full max-w-[220px]"
        role="img"
        aria-label={`Postava ${VIEW_LABEL[view]}, ${pins.length === 0 ? 'bez značek' : `značky ${pins.map((p) => p.number).join(', ')}`}`}
      >
        <path d={BODY_PATH} className="report-body-figure" strokeWidth={1.5} />
        {pins.map((pin) =>
          pin.bodyPoint ? (
            <g key={pin.number}>
              <circle
                cx={pin.bodyPoint.x * BODY_VIEWBOX.width}
                cy={pin.bodyPoint.y * BODY_VIEWBOX.height}
                r={9}
                className="report-body-pin"
                strokeWidth={2}
              />
              <text
                x={pin.bodyPoint.x * BODY_VIEWBOX.width}
                y={pin.bodyPoint.y * BODY_VIEWBOX.height + 4}
                textAnchor="middle"
                fontSize={11}
                fontWeight="bold"
                className="report-body-pin-label"
              >
                {pin.number}
              </text>
            </g>
          ) : null,
        )}
      </svg>
      <figcaption className="text-footnote text-fg-secondary">{VIEW_LABEL[view]}</figcaption>
    </figure>
  );
}
