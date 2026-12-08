#!/usr/bin/env node
// Contrast check for packages/tokens/src/styles/tokens.css.
// Usage: node docs/design/scripts/contrast.mjs [--write]
//   --write  also writes docs/design/contrast.md
// Exit code 1 if any pair fails its WCAG 2.2 threshold or a colour is outside sRGB.
// No dependencies: OKLCH → linear sRGB (Björn Ottosson's OKLab matrices) → WCAG luminance.

import { readFileSync, writeFileSync } from 'node:fs';
import { dirname, resolve } from 'node:path';
import { fileURLToPath } from 'node:url';

const here = dirname(fileURLToPath(import.meta.url));
const root = resolve(here, '../../..');
const cssPath = resolve(root, 'packages/tokens/src/styles/tokens.css');
const outPath = resolve(root, 'docs/design/contrast.md');
const css = readFileSync(cssPath, 'utf8').replace(/\/\*[\s\S]*?\*\//g, '');

// ── Parse top-level rules (skip @media, @theme) ────────────────────────────
function topLevelRules(src) {
  const rules = [];
  let depth = 0, start = 0, prelude = '';
  for (let i = 0; i < src.length; i++) {
    const ch = src[i];
    if (ch === '{') {
      if (depth === 0) { prelude = src.slice(start, i).trim(); start = i + 1; }
      depth++;
    } else if (ch === '}') {
      depth--;
      if (depth === 0) {
        if (!prelude.startsWith('@')) rules.push({ selector: prelude, body: src.slice(start, i) });
        start = i + 1;
      }
    }
  }
  return rules;
}

function decls(body) {
  const out = {};
  for (const m of body.matchAll(/(--[\w-]+)\s*:\s*([^;]+);/g)) out[m[1]] = m[2].trim().replace(/\s+/g, ' ');
  return out;
}

const rules = topLevelRules(css).map((r) => ({
  selectors: r.selector.split(',').map((s) => s.trim()),
  vars: decls(r.body),
}));

function varsFor(theme, contrast) {
  const v = {};
  for (const r of rules) {
    const applies = r.selectors.some((s) =>
      s === ':root' || s === '[data-theme]' ||
      (s === `[data-theme="${theme}"]`) ||
      (contrast === 'more' && s === '[data-contrast="more"]'));
    if (applies) Object.assign(v, r.vars);
  }
  return v;
}

function resolveVar(v, name, seen = new Set()) {
  if (seen.has(name)) throw new Error(`cycle at ${name}`);
  seen.add(name);
  const raw = v[name];
  if (raw === undefined) throw new Error(`undefined ${name}`);
  const m = raw.match(/^var\((--[\w-]+)\)$/);
  return m ? resolveVar(v, m[1], seen) : raw;
}

// ── Colour maths ───────────────────────────────────────────────────────────
function parseOklch(s) {
  const m = s.match(/^oklch\(\s*([\d.]+)\s+([\d.]+)\s+([\d.]+)\s*(?:\/\s*([\d.]+))?\s*\)$/);
  if (!m) throw new Error(`not an oklch colour: ${s}`);
  return { L: +m[1], C: +m[2], H: +m[3], alpha: m[4] === undefined ? 1 : +m[4] };
}
function oklchToLinearSrgb({ L, C, H }) {
  const h = (H * Math.PI) / 180, a = C * Math.cos(h), b = C * Math.sin(h);
  const l_ = L + 0.3963377774 * a + 0.2158037573 * b;
  const m_ = L - 0.1055613458 * a - 0.0638541728 * b;
  const s_ = L - 0.0894841775 * a - 1.291485548 * b;
  const l = l_ ** 3, m = m_ ** 3, s = s_ ** 3;
  return [
    4.0767416621 * l - 3.3077115913 * m + 0.2309699292 * s,
    -1.2684380046 * l + 2.6097574011 * m - 0.3413193965 * s,
    -0.0041960863 * l - 0.7034186147 * m + 1.707614701 * s,
  ];
}
const clamp = (x) => Math.min(1, Math.max(0, x));
const inGamut = (rgb) => rgb.every((x) => x >= -0.0005 && x <= 1.0005);
const luminance = (rgb) => 0.2126 * clamp(rgb[0]) + 0.7152 * clamp(rgb[1]) + 0.0722 * clamp(rgb[2]);
const ratio = (a, b) => {
  const [hi, lo] = [luminance(a), luminance(b)].sort((x, y) => y - x);
  return (hi + 0.05) / (lo + 0.05);
};
const toHex = (rgb) =>
  '#' + rgb.map((x) => {
    x = clamp(x);
    x = x <= 0.0031308 ? 12.92 * x : 1.055 * x ** (1 / 2.4) - 0.055;
    return Math.round(x * 255).toString(16).padStart(2, '0');
  }).join('');

// ── Pairs to check: [foreground role, background role, minimum, what] ─────
const TEXT = 4.5, LARGE = 3, UI = 3, SUN = 7;
const pairs = [
  ['--zd-text-primary', '--zd-bg-canvas', SUN, 'Body text'],
  ['--zd-text-primary', '--zd-bg-subtle', SUN, 'Body text on grouped background'],
  ['--zd-text-primary', '--zd-bg-raised', SUN, 'Body text in sheets'],
  ['--zd-text-secondary', '--zd-bg-canvas', SUN, 'Secondary text (sunlight target 7:1)'],
  ['--zd-text-secondary', '--zd-bg-subtle', SUN, 'Secondary text on grouped background'],
  ['--zd-text-secondary', '--zd-bg-control', TEXT, 'Secondary text on controls'],
  ['--zd-text-tertiary', '--zd-bg-canvas', TEXT, 'Tertiary text: timestamps, placeholders'],
  ['--zd-text-tertiary', '--zd-bg-subtle', TEXT, 'Tertiary text on grouped background'],
  ['--zd-text-tertiary', '--zd-bg-control', TEXT, 'Placeholder inside a filled input'],
  ['--zd-border-strong', '--zd-bg-canvas', UI, 'Input / checkbox boundary'],
  ['--zd-border-strong', '--zd-bg-subtle', UI, 'Input boundary on grouped background'],
  ['--zd-focus-ring', '--zd-bg-canvas', UI, 'Focus ring'],
  ['--zd-focus-ring', '--zd-bg-subtle', UI, 'Focus ring on grouped background'],
  ['--zd-text-on-accent', '--zd-accent-solid', TEXT, 'Primary button label'],
  ['--zd-text-on-accent', '--zd-accent-solid-hover', TEXT, 'Primary button label, pressed'],
  ['--zd-accent-solid', '--zd-bg-canvas', UI, 'Primary button against the page'],
  ['--zd-accent-text', '--zd-bg-canvas', TEXT, 'Accent text, links'],
  ['--zd-accent-text', '--zd-accent-subtle', TEXT, 'Selected item text'],
  ['--zd-success-text', '--zd-success-subtle', TEXT, 'Success callout text'],
  ['--zd-danger-text', '--zd-bg-canvas', TEXT, 'Danger text'],
  ['--zd-danger-text', '--zd-danger-subtle', TEXT, 'Danger callout text (allergy, double dose)'],
  ['--zd-danger-strong', '--zd-danger-subtle', SUN, 'Danger callout heading'],
  ['--zd-text-on-danger', '--zd-danger-solid', TEXT, 'Danger button label'],
  ['--zd-danger-solid', '--zd-bg-canvas', UI, 'Danger solid against the page'],
  ['--zd-warning-text', '--zd-bg-canvas', TEXT, 'Warning text'],
  ['--zd-warning-text', '--zd-warning-subtle', TEXT, 'Warning callout text'],
  ['--zd-warning-strong', '--zd-warning-subtle', SUN, 'Warning callout heading'],
  ['--zd-text-on-warning', '--zd-warning-solid', TEXT, 'Label on amber (refused swipe)'],
  ['--zd-info-text', '--zd-bg-canvas', TEXT, 'Info text'],
  ['--zd-info-text', '--zd-info-subtle', TEXT, 'Info callout text'],
  ['--zd-text-on-info', '--zd-info-solid', TEXT, 'Label on blue (not-here swipe)'],
  ['--zd-text-on-accent', '--zd-dose-given', TEXT, 'Label on green (given swipe)'],
  ['--zd-dose-given', '--zd-bg-canvas', UI, 'Given status icon'],
  ['--zd-dose-refused', '--zd-bg-canvas', 1, 'Refused icon (always on a dark glyph, see doc)'],
  ['--zd-warning-text', '--zd-bg-subtle', TEXT, 'Refused label in a row'],
  ['--zd-dose-absent', '--zd-bg-canvas', UI, 'Not-here status icon'],
  ['--zd-dose-double', '--zd-bg-canvas', UI, 'Double-dose icon'],
  ['--zd-ring-fill', '--zd-ring-track', UI, 'Progress ring fill vs track'],
  ['--zd-ring-track', '--zd-bg-canvas', 1, 'Ring track (decorative)'],
  ['--zd-body-stroke', '--zd-bg-canvas', UI, 'Body-map outline'],
  ['--zd-pin', '--zd-body-fill', UI, 'Body-map pin'],
  ['--zd-pin-selected', '--zd-body-fill', UI, 'Selected pin'],
  ['--zd-text-inverse', '--zd-bg-inverse', SUN, 'Toast text'],
  ['--zd-toast-action', '--zd-bg-inverse', TEXT, 'Toast action (Zpět)'],
  ['--zd-ink', '--zd-bg-raised', SUN, 'Signature ink'],
  ['--zd-text-primary', '--zd-bg-segment-selected', SUN, 'Selected segment label'],
  ['--zd-text-primary', '--zd-bg-control', SUN, 'Label on a control (secondary button)'],
  ['--zd-border-subtle', '--zd-bg-canvas', 1, 'Row divider (decorative, no minimum)'],
];

function run(theme, contrast) {
  const v = varsFor(theme, contrast);
  const rows = [];
  let failures = 0;
  const colour = (name) => {
    const raw = resolveVar(v, name);
    const c = parseOklch(raw);
    const rgb = oklchToLinearSrgb(c);
    return { raw, rgb, hex: toHex(rgb), gamut: inGamut(rgb) };
  };
  for (const [fg, bg, min, what] of pairs) {
    const f = colour(fg), b = colour(bg);
    const r = ratio(f.rgb, b.rgb);
    const pass = r >= min && f.gamut && b.gamut;
    if (!pass) failures++;
    rows.push({ fg, bg, what, min, r, pass, fhex: f.hex, bhex: b.hex, gamut: f.gamut && b.gamut });
  }
  // Gamut check of every primitive
  const outOfGamut = Object.keys(v)
    .filter((k) => /^--zd-(gray|green|red|amber|blue)-\d+$/.test(k))
    .filter((k) => !colour(k).gamut);
  failures += outOfGamut.length;
  return { rows, failures, outOfGamut, v, colour };
}

const themes = [
  ['light', 'normal'], ['dark', 'normal'], ['light', 'more'], ['dark', 'more'],
];
let md = `# Contrast report\n\n` +
  `Generated by \`node docs/design/scripts/contrast.mjs --write\` from ` +
  `\`packages/tokens/src/styles/tokens.css\`. Do not edit by hand.\n\n` +
  `Thresholds (WCAG 2.2 AA): text 4.5:1, large text and UI boundaries 3:1. ` +
  `This product raises body and secondary text to **7:1** for outdoor use ` +
  `(see 01-direction.md, principle 2). A minimum of 1 marks a decorative pair ` +
  `that is listed for information only.\n\n`;
let totalFailures = 0;
for (const [theme, contrast] of themes) {
  const { rows, failures, outOfGamut } = run(theme, contrast);
  totalFailures += failures;
  md += `## ${theme}${contrast === 'more' ? ' · more contrast' : ''}\n\n`;
  md += `| Foreground | Background | Use | Ratio | Min | |\n|---|---|---|---:|---:|---|\n`;
  for (const r of rows) {
    md += `| \`${r.fg.replace('--zd-', '')}\` ${r.fhex} | \`${r.bg.replace('--zd-', '')}\` ${r.bhex} | ${r.what} | ${r.r.toFixed(2)} | ${r.min === 1 ? '—' : r.min} | ${r.pass ? 'pass' : '**FAIL**'} |\n`;
  }
  if (outOfGamut.length) md += `\nOut of sRGB gamut: ${outOfGamut.join(', ')}\n`;
  md += `\n`;
  const short = rows.filter((r) => !r.pass).map((r) => `${r.fg} on ${r.bg} = ${r.r.toFixed(2)} (min ${r.min})`);
  console.log(`${theme}/${contrast}: ${rows.length} pairs, ${failures} failures${short.length ? '\n  ' + short.join('\n  ') : ''}${outOfGamut.length ? '\n  out of gamut: ' + outOfGamut.join(', ') : ''}`);
}

// Hex table of primitives (for the native generator and for review)
md += `## Primitive ramps (hex, for reference)\n\n| Step | ${['gray', 'green', 'red', 'amber', 'blue'].flatMap((n) => [`${n} light`, `${n} dark`]).join(' | ')} |\n|---|${'---|'.repeat(10)}\n`;
const L = run('light', 'normal'), D = run('dark', 'normal');
for (let i = 1; i <= 12; i++) {
  md += `| ${i} | ${['gray', 'green', 'red', 'amber', 'blue'].flatMap((n) => [L.colour(`--zd-${n}-${i}`).hex, D.colour(`--zd-${n}-${i}`).hex]).join(' | ')} |\n`;
}

if (process.argv.includes('--write')) {
  writeFileSync(outPath, md);
  console.log(`wrote ${outPath}`);
}
process.exit(totalFailures ? 1 : 0);
