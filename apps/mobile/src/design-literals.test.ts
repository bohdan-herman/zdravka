import { readdirSync, readFileSync } from 'node:fs';
import { join, relative } from 'node:path';
import { describe, expect, it } from '@jest/globals';
import { colorsFor } from '@zdravka/tokens/native';
import config from '../app.config';

const root = join(__dirname, '..');

function sources(dir: string): string[] {
  return readdirSync(dir, { withFileTypes: true }).flatMap((entry) => {
    const path = join(dir, entry.name);
    if (entry.isDirectory()) return entry.name === 'migrations' ? [] : sources(path);
    return /\.tsx?$/.test(entry.name) && !/\.test\.tsx?$/.test(entry.name) ? [path] : [];
  });
}

const files = [...sources(join(root, 'src')), ...sources(join(root, 'app')), join(root, 'app.config.ts')];

/** A QR code must stay pure black on white whatever the theme (scanner contrast). */
const HEX_ALLOWED = new Set(['src/features/camp/InviteQr.tsx']);

// Design N-8: border widths and colours come from the tokens, not literals.
describe('design literals', () => {
  it('has no numeric border width in the app code', () => {
    const hits = files.flatMap((file) =>
      readFileSync(file, 'utf8')
        .split('\n')
        .filter((line) => /border\w*Width:[^,]*\b[1-9]\d*\b/.test(line) && !/theme\./.test(line))
        .map((line) => `${relative(root, file)}: ${line.trim()}`),
    );
    expect(hits).toEqual([]);
  });

  it('has no hex colour in the app code outside the QR code', () => {
    const hits = files
      .filter((file) => !HEX_ALLOWED.has(relative(root, file)))
      .flatMap((file) =>
        readFileSync(file, 'utf8')
          .split('\n')
          .filter((line) => /['"`]#[0-9a-fA-F]{3,8}['"`]/.test(line))
          .map((line) => `${relative(root, file)}: ${line.trim()}`),
      );
    expect(hits).toEqual([]);
  });

  it('takes the Android icon background from the accent token', () => {
    expect(config.android?.adaptiveIcon?.backgroundColor).toBe(colorsFor('light').accentSolid);
  });
});
