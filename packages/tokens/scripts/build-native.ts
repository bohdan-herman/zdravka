/**
 * Generates the typed React Native theme from the single token source.
 *
 *   node packages/tokens/scripts/build-native.ts          → writes dist/native.ts
 *   node packages/tokens/scripts/build-native.ts --check  → exits 1 if dist/native.ts is stale
 *
 * Source:  packages/tokens/src/styles/tokens.css (owned by design-director)
 * Output:  packages/tokens/dist/native.ts (generated; the mobile app imports it)
 * Spec:    docs/design/02-design-system.md § 9 "Native theme"
 *
 * Runs on Node ≥ 23.6 (built-in TypeScript type stripping), no dependencies.
 * Colours: OKLCH → sRGB hex with Björn Ottosson's OKLab matrices; values must
 * already be inside the sRGB gamut (docs/design/scripts/contrast.mjs checks).
 */
import { readFileSync, writeFileSync, mkdirSync, existsSync } from 'node:fs';
import { dirname, resolve } from 'node:path';
import { fileURLToPath } from 'node:url';

const here = dirname(fileURLToPath(import.meta.url));
const pkg = resolve(here, '..');
const cssPath = resolve(pkg, 'src/styles/tokens.css');
const outPath = resolve(pkg, 'dist/native.ts');

type Vars = Record<string, string>;
type Rule = { selectors: string[]; vars: Vars };

const css = readFileSync(cssPath, 'utf8').replace(/\/\*[\s\S]*?\*\//g, '');

function topLevelRules(src: string): Rule[] {
  const rules: Rule[] = [];
  let depth = 0;
  let start = 0;
  let prelude = '';
  for (let i = 0; i < src.length; i++) {
    const ch = src[i];
    if (ch === '{') {
      if (depth === 0) {
        prelude = src.slice(start, i).trim();
        start = i + 1;
      }
      depth++;
    } else if (ch === '}') {
      depth--;
      if (depth === 0) {
        if (!prelude.startsWith('@')) {
          const vars: Vars = {};
          for (const m of src.slice(start, i).matchAll(/(--[\w-]+)\s*:\s*([^;]+);/g)) {
            vars[m[1]!] = m[2]!.trim().replace(/\s+/g, ' ');
          }
          rules.push({ selectors: prelude.split(',').map((s) => s.trim()), vars });
        }
        start = i + 1;
      }
    }
  }
  return rules;
}

const rules = topLevelRules(css);

function varsFor(theme: 'light' | 'dark', contrast: 'normal' | 'more'): Vars {
  const v: Vars = {};
  for (const r of rules) {
    const applies = r.selectors.some(
      (s) =>
        s === ':root' ||
        s === '[data-theme]' ||
        s === `[data-theme="${theme}"]` ||
        (contrast === 'more' && s === '[data-contrast="more"]'),
    );
    if (applies) Object.assign(v, r.vars);
  }
  return v;
}

function resolveValue(v: Vars, raw: string, seen = new Set<string>()): string {
  return raw.replace(/var\((--[\w-]+)\)/g, (_, name: string) => {
    if (seen.has(name)) throw new Error(`token cycle at ${name}`);
    const next = v[name];
    if (next === undefined) throw new Error(`undefined token ${name}`);
    return resolveValue(v, next, new Set([...seen, name]));
  });
}

// ── Colour ─────────────────────────────────────────────────────────────────
function oklchToSrgb(L: number, C: number, H: number): [number, number, number] {
  const h = (H * Math.PI) / 180;
  const a = C * Math.cos(h);
  const b = C * Math.sin(h);
  const l = (L + 0.3963377774 * a + 0.2158037573 * b) ** 3;
  const m = (L - 0.1055613458 * a - 0.0638541728 * b) ** 3;
  const s = (L - 0.0894841775 * a - 1.291485548 * b) ** 3;
  const lin = [
    4.0767416621 * l - 3.3077115913 * m + 0.2309699292 * s,
    -1.2684380046 * l + 2.6097574011 * m - 0.3413193965 * s,
    -0.0041960863 * l - 0.7034186147 * m + 1.707614701 * s,
  ];
  return lin.map((x) => {
    const c = Math.min(1, Math.max(0, x));
    return Math.round((c <= 0.0031308 ? 12.92 * c : 1.055 * c ** (1 / 2.4) - 0.055) * 255);
  }) as [number, number, number];
}

const OKLCH = /oklch\(\s*([\d.]+)\s+([\d.]+)\s+([\d.]+)\s*(?:\/\s*([\d.]+))?\s*\)/g;

function toNativeColor(value: string): string {
  return value.replace(OKLCH, (_, L: string, C: string, H: string, A?: string) => {
    const [r, g, b] = oklchToSrgb(+L, +C, +H);
    if (A === undefined || +A >= 1) return '#' + [r, g, b].map((n) => n.toString(16).padStart(2, '0')).join('');
    return `rgba(${r}, ${g}, ${b}, ${+A})`;
  });
}

// ── Helpers ────────────────────────────────────────────────────────────────
const camel = (s: string) => s.replace(/-([a-z0-9])/g, (_, c: string) => c.toUpperCase());
const px = (s: string) => {
  const m = s.match(/^(-?[\d.]+)(px|ms)?$/);
  if (!m) throw new Error(`not a number: ${s}`);
  return +m[1]!;
};
const bezier = (s: string) => {
  const m = s.match(/cubic-bezier\(([^)]+)\)/);
  if (!m) throw new Error(`not a cubic-bezier: ${s}`);
  return m[1]!.split(',').map((n) => +n.trim()) as [number, number, number, number];
};

const ROLE_PREFIXES = ['--zd-bg-', '--zd-border-subtle', '--zd-border-default', '--zd-border-strong', '--zd-text-primary',
  '--zd-text-secondary', '--zd-text-tertiary', '--zd-text-disabled', '--zd-text-inverse', '--zd-text-on-', '--zd-accent-',
  '--zd-focus-ring', '--zd-success-', '--zd-danger-', '--zd-warning-', '--zd-info-', '--zd-dose-', '--zd-ring-',
  '--zd-body-', '--zd-pin', '--zd-ink', '--zd-scrim', '--zd-toast-'];

function colorRoles(theme: 'light' | 'dark', contrast: 'normal' | 'more'): Record<string, string> {
  const v = varsFor(theme, contrast);
  const out: Record<string, string> = {};
  for (const name of Object.keys(v).sort()) {
    if (!ROLE_PREFIXES.some((p) => name.startsWith(p))) continue;
    out[camel(name.replace('--zd-', ''))] = toNativeColor(resolveValue(v, v[name]!));
  }
  return out;
}

function palette(theme: 'light' | 'dark'): Record<string, string> {
  const v = varsFor(theme, 'normal');
  const out: Record<string, string> = {};
  for (const name of Object.keys(v)) {
    const m = name.match(/^--zd-(gray|green|red|amber|blue)-(\d+)$/);
    if (m) out[`${m[1]}${m[2]}`] = toNativeColor(v[name]!);
  }
  out.white = '#ffffff';
  return out;
}

const base = varsFor('light', 'normal');
const val = (name: string) => resolveValue(base, base[name] ?? (() => { throw new Error(`missing ${name}`); })());

const TYPE_ROLES = ['caption', 'footnote', 'body', 'title-3', 'title-2', 'title-1', 'display'] as const;
const type: Record<string, { fontSize: number; lineHeight: number; letterSpacing: number; maxFontSizeMultiplier: number }> = {};
for (const role of TYPE_ROLES) {
  const size = px(val(`--zd-text-${role}`));
  const ls = val(`--zd-text-${role}-ls`);
  const em = ls === '0' ? 0 : +ls.replace('em', '');
  type[camel(role)] = {
    fontSize: size,
    lineHeight: px(val(`--zd-text-${role}-lh`)),
    letterSpacing: Math.round(em * size * 100) / 100,
    maxFontSizeMultiplier: +val(`--zd-text-${role}-max-scale`),
  };
}

const pick = (re: RegExp, map: (s: string) => number = px) => {
  const out: Record<string, number> = {};
  for (const name of Object.keys(base)) {
    const m = name.match(re);
    if (m) out[camel(m[1]!)] = map(val(name));
  }
  return out;
};

const spring = (name: string) => {
  const [stiffness, damping, mass] = val(name).split(/\s+/).map(Number);
  return { stiffness, damping, mass };
};

const shadows = (theme: 'light' | 'dark') => {
  const v = varsFor(theme, 'normal');
  const out: Record<string, string> = {};
  for (const n of ['1', '2', '3']) out[`level${n}`] = toNativeColor(resolveValue(v, v[`--zd-shadow-${n}`]!));
  return out;
};

const theme = {
  colors: {
    light: colorRoles('light', 'normal'),
    dark: colorRoles('dark', 'normal'),
    lightMoreContrast: colorRoles('light', 'more'),
    darkMoreContrast: colorRoles('dark', 'more'),
  },
  palette: { light: palette('light'), dark: palette('dark') },
  fontFamily: {
    regular: val('--zd-font-native-regular'),
    medium: val('--zd-font-native-medium'),
    semibold: val('--zd-font-native-semibold'),
    bold: val('--zd-font-native-bold'),
  },
  type,
  space: pick(/^--zd-space-(\d+)$/),
  screenMargin: px(val('--zd-screen-margin')),
  size: pick(/^--zd-size-([\w-]+)$/),
  iconStroke: px(val('--zd-icon-stroke')),
  radius: pick(/^--zd-radius-(sm|md|lg|full)$/),
  borderWidth: {
    container: px(val('--zd-border-container')),
    control: px(val('--zd-border-control')),
    focus: px(val('--zd-focus-width')),
    focusOffset: px(val('--zd-focus-offset')),
  },
  shadow: { light: shadows('light'), dark: shadows('dark') },
  duration: pick(/^--zd-duration-([\w]+)$/),
  easing: {
    out: bezier(val('--zd-ease-out')),
    in: bezier(val('--zd-ease-in')),
    inOut: bezier(val('--zd-ease-in-out')),
    emphasized: bezier(val('--zd-ease-emphasized')),
  },
  spring: { snap: spring('--zd-spring-snap'), pin: spring('--zd-spring-pin') },
  swipe: { commit: +val('--zd-swipe-commit'), long: +val('--zd-swipe-long') },
};

const body = `/* eslint-disable */
// GENERATED by packages/tokens/scripts/build-native.ts from src/styles/tokens.css.
// Do not edit by hand — change the CSS tokens and run the script.

export const theme = ${JSON.stringify(theme, null, 2)} as const;

export type ColorRole = keyof typeof theme.colors.light;
export type ThemeColors = Readonly<Record<ColorRole, string>>;
export type TypeRole = keyof typeof theme.type;
export type Space = keyof typeof theme.space;

/** Pick the colour set for the current scheme and contrast setting. */
export function colorsFor(scheme: 'light' | 'dark', moreContrast = false): ThemeColors {
  if (scheme === 'dark') return moreContrast ? theme.colors.darkMoreContrast : theme.colors.dark;
  return moreContrast ? theme.colors.lightMoreContrast : theme.colors.light;
}
`;

if (process.argv.includes('--check')) {
  const current = existsSync(outPath) ? readFileSync(outPath, 'utf8') : '';
  if (current !== body) {
    console.error('packages/tokens/dist/native.ts is stale — run node packages/tokens/scripts/build-native.ts');
    process.exit(1);
  }
  console.log('native tokens up to date');
} else {
  mkdirSync(dirname(outPath), { recursive: true });
  writeFileSync(outPath, body);
  console.log(`wrote ${outPath}`);
}
