#!/usr/bin/env node
// Renders the design prototypes to PNG with Playwright (device emulation).
//
//   node docs/design/scripts/render.mjs [filter]
//
// Needs `playwright-core` (a dev dependency of apps/web from M0 on). Until the
// workspace exists, point PLAYWRIGHT_CORE at any local copy, e.g.
//   PLAYWRIGHT_CORE=/path/to/node_modules/playwright-core node docs/design/scripts/render.mjs
// The installed Google Chrome is used, so no browser download is needed
// (override with CHROME=/path/to/chrome).
//
// Viewports: iOS 393×852 (iPhone 15/16/17), Android 412×915 (Pixel class),
// mobile web 375×812, desktop web 1440×900. Device scale factor 2.

import { createRequire } from 'node:module';
import { dirname, resolve } from 'node:path';
import { fileURLToPath, pathToFileURL } from 'node:url';
import { mkdirSync } from 'node:fs';

const here = dirname(fileURLToPath(import.meta.url));
const root = resolve(here, '../../..');
const proto = resolve(root, 'docs/design/prototypes');
const out = resolve(root, 'docs/design/screenshots');
mkdirSync(out, { recursive: true });

const require = createRequire(import.meta.url);
const pwPath = process.env.PLAYWRIGHT_CORE || 'playwright-core';
const { chromium } = require(pwPath);
const executablePath = process.env.CHROME || '/Applications/Google Chrome.app/Contents/MacOS/Google Chrome';
const filter = process.argv[2] || '';

const IOS = { width: 393, height: 852, mobile: true };
const AND = { width: 412, height: 915, mobile: true };
const WEB = { width: 375, height: 812, mobile: true };
const DESK = { width: 1440, height: 900, mobile: false };

const shots = [];
for (const theme of ['light', 'dark']) {
  shots.push(
    ['today.html', IOS, `platform=ios&theme=${theme}`, `today-ios-${theme}`],
    ['today.html', AND, `platform=android&theme=${theme}`, `today-android-${theme}`],
    ['today.html', IOS, `platform=ios&theme=${theme}&state=undo`, `today-undo-ios-${theme}`],
    ['child.html', IOS, `platform=ios&theme=${theme}`, `child-ios-${theme}`],
    ['child.html', AND, `platform=android&theme=${theme}`, `child-android-${theme}`],
    ['tick.html', IOS, `platform=ios&theme=${theme}`, `tick-ios-${theme}`],
    ['tick.html', AND, `platform=android&theme=${theme}`, `tick-android-${theme}`],
    ['inbox.html', IOS, `platform=ios&theme=${theme}`, `inbox-ios-${theme}`],
    ['inbox.html', AND, `platform=android&theme=${theme}`, `inbox-android-${theme}`],
    ['departure.html', IOS, `platform=ios&theme=${theme}`, `departure-ios-${theme}`],
    ['departure.html', AND, `platform=android&theme=${theme}`, `departure-android-${theme}`],
    ['parent-form.html', WEB, `theme=${theme}`, `parent-form-375-${theme}`],
    ['declaration.html', WEB, `theme=${theme}`, `declaration-375-${theme}`],
    ['report.html', WEB, `theme=${theme}`, `report-375-${theme}`],
    ['landing.html', DESK, `theme=${theme}`, `landing-1440-${theme}`],
    ['landing.html', WEB, `theme=${theme}`, `landing-375-${theme}`],
    ['states.html', { width: 1440, height: 900, mobile: false, full: true }, `theme=${theme}`, `states-1440-${theme}`],
  );
}
shots.push(
  ['today.html', IOS, 'platform=ios&theme=light&state=empty', 'today-empty-ios-light'],
  ['report.html', DESK, 'theme=light', 'report-1440-light'],
  ['landing.html', DESK, 'theme=light&full=1', 'landing-1440-full-light', true],
  ['parent-form.html', WEB, 'theme=light&state=error', 'parent-form-error-375-light'],
  ['declaration.html', WEB, 'theme=light&full=1', 'declaration-375-full-light', true],
  ['declaration.html', WEB, 'theme=light&state=typed&full=1', 'declaration-typed-375-light', true],
  ['today.html', IOS, 'platform=ios&theme=light&contrast=more', 'today-ios-more-contrast-light'],
);

const browser = await chromium.launch({ executablePath });
try {
  for (const [file, vp, query, name, fullOverride] of shots) {
    if (filter && !name.includes(filter)) continue;
    const ctx = await browser.newContext({
      viewport: { width: vp.width, height: vp.height },
      deviceScaleFactor: 2,
      isMobile: vp.mobile,
      hasTouch: vp.mobile,
      locale: 'cs-CZ',
      timezoneId: 'Europe/Prague',
    });
    const page = await ctx.newPage();
    await page.goto(`${pathToFileURL(resolve(proto, file)).href}?${query}`, { waitUntil: 'networkidle' });
    await page.evaluate(() => document.fonts.ready);
    await page.waitForFunction(() => document.title.endsWith('— ready'));
    await page.screenshot({ path: resolve(out, `${name}.png`), fullPage: Boolean(vp.full || fullOverride) });
    await ctx.close();
    console.log(`rendered ${name}.png`);
  }
} finally {
  await browser.close();
}
