import { BODY_VIEWBOX } from './figure.ts';

export type BodyView = 'front' | 'back';

/** A named place on the body, with its centre in viewBox units for one view. */
export type Region = { code: string; label: string; view: BodyView; x: number; y: number };

type Side = { suffix: 'l' | 'r'; label: string };

/**
 * Regions with their centres (viewBox 200 × 430). Laterality is the child's:
 * on the front the child's right is on the viewer's left, on the back it is
 * on the viewer's right. Labels carry the right Czech gender.
 */
function paired(
  code: string,
  left: string,
  right: string,
  viewerLeftX: number,
  y: number,
  views: readonly BodyView[],
): Region[] {
  const sides: Side[] = [
    { suffix: 'l', label: left },
    { suffix: 'r', label: right },
  ];
  return views.flatMap((view) =>
    sides.map(({ suffix, label }) => {
      // Front: the child's right sits at the viewer's left; back: the child's left does.
      const onViewerLeft = view === 'front' ? suffix === 'r' : suffix === 'l';
      return {
        code: `${code}_${suffix}`,
        label,
        view,
        x: onViewerLeft ? viewerLeftX : BODY_VIEWBOX.width - viewerLeftX,
        y,
      };
    }),
  );
}

const single = (code: string, label: string, view: BodyView, x: number, y: number): Region => ({
  code,
  label,
  view,
  x,
  y,
});

const BOTH: readonly BodyView[] = ['front', 'back'];

export const REGIONS: readonly Region[] = [
  single('head', 'hlava', 'front', 100, 35),
  single('head', 'hlava', 'back', 100, 35),
  ...paired('behind_ear', 'za levým uchem', 'za pravým uchem', 80, 42, ['back']),
  single('neck', 'krk', 'front', 100, 70),
  single('neck', 'krk', 'back', 100, 70),
  ...paired('shoulder', 'levé rameno', 'pravé rameno', 66, 90, BOTH),
  ...paired('armpit', 'levé podpaží', 'pravé podpaží', 60, 115, ['front']),
  ...paired('upper_arm', 'levá paže', 'pravá paže', 48, 135, BOTH),
  ...paired('elbow', 'levý loket', 'pravý loket', 40, 178, BOTH),
  ...paired('forearm', 'levé předloktí', 'pravé předloktí', 33, 205, BOTH),
  ...paired('wrist', 'levé zápěstí', 'pravé zápěstí', 27, 235, BOTH),
  ...paired('hand', 'levá ruka', 'pravá ruka', 22, 258, BOTH),
  single('chest', 'hrudník', 'front', 100, 118),
  single('abdomen', 'břicho', 'front', 100, 180),
  ...paired('groin', 'levé tříslo', 'pravé tříslo', 86, 236, ['front']),
  single('back_upper', 'horní část zad', 'back', 100, 125),
  single('back_lower', 'dolní část zad', 'back', 100, 190),
  ...paired('buttock', 'levá hýždě', 'pravá hýždě', 84, 232, ['back']),
  ...paired('thigh', 'levé stehno', 'pravé stehno', 79, 282, BOTH),
  ...paired('knee', 'levé koleno', 'pravé koleno', 77, 320, ['front']),
  ...paired('popliteal', 'levá podkolenní jamka', 'pravá podkolenní jamka', 77, 320, ['back']),
  ...paired('shin', 'levý bérec', 'pravý bérec', 76, 365, ['front']),
  ...paired('calf', 'levé lýtko', 'pravé lýtko', 76, 362, ['back']),
  ...paired('ankle', 'levý kotník', 'pravý kotník', 76, 400, BOTH),
  ...paired('foot', 'levé chodidlo', 'pravé chodidlo', 73, 415, BOTH),
];

/** The region at a normalised point (0–1) on a view: the one whose centre is nearest. */
export function regionAt(view: BodyView, x: number, y: number): Region {
  const px = x * BODY_VIEWBOX.width;
  const py = y * BODY_VIEWBOX.height;
  let best: Region | null = null;
  let bestDistance = Infinity;
  for (const region of REGIONS) {
    if (region.view !== view) continue;
    const distance = (region.x - px) ** 2 + (region.y - py) ** 2;
    if (distance < bestDistance) {
      best = region;
      bestDistance = distance;
    }
  }
  if (!best) throw new Error(`no regions for ${view}`);
  return best;
}

/** The normalised centre of a region on a view (*Vybrat ze seznamu* places the pin there). */
export function regionCentre(view: BodyView, code: string): { x: number; y: number } | null {
  const region = REGIONS.find((r) => r.view === view && r.code === code);
  return region ? { x: region.x / BODY_VIEWBOX.width, y: region.y / BODY_VIEWBOX.height } : null;
}

/** The Czech label of a stored region code, e.g. `knee_l` → *levé koleno*. */
export function regionLabel(code: string): string {
  return REGIONS.find((region) => region.code === code)?.label ?? code;
}

/** The regions of a view, top to bottom, for the list picker and screen readers. */
export function regionsOf(view: BodyView): Region[] {
  return REGIONS.filter((region) => region.view === view).sort((a, b) => a.y - b.y || a.x - b.x);
}

const fold = (text: string) => text.normalize('NFD').replace(/\p{M}/gu, '').toLowerCase();

/**
 * Czech labels are inflected ("záda" is listed as "část zad"), so a query word
 * longer than three letters is matched without its final vowel.
 */
const stem = (word: string) => (word.length > 3 ? word.replace(/[aeiouy]$/, '') : word);

/** Search the list without diacritics, every query word must match (*Vybrat ze seznamu*). */
export function searchRegions(view: BodyView, query: string): Region[] {
  const words = fold(query).split(/\s+/).filter(Boolean).map(stem);
  return regionsOf(view).filter((region) => {
    const label = fold(region.label);
    return words.every((word) => label.includes(word));
  });
}
