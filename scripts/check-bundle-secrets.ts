/**
 * Pre-deploy check: no local env file or secret ends up in what we ship.
 *
 *   node scripts/check-bundle-secrets.ts
 *
 * 1. Plants canary env files (`.env*`, `.dev.vars`) with random values wherever
 *    no such file exists — at the root, in apps/api and in apps/web — and reads
 *    the secret-looking values of the env files that do exist.
 * 2. Builds the static export and bundles the Worker for every environment with
 *    `wrangler deploy --dry-run --outdir` (nothing is uploaded).
 * 3. Fails if any canary or secret value, a postgres URL with a password or a
 *    private key appears in the Worker bundle or the static assets, or if an env
 *    file sits in the assets directory. Planted files are always removed.
 */
import { execFileSync } from 'node:child_process';
import { randomBytes } from 'node:crypto';
import { mkdtempSync, readdirSync, readFileSync, rmSync, statSync, writeFileSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { basename, join, relative } from 'node:path';
import { findLeaks, isEnvFile, secretMarkers, type Leak, type Marker } from './bundle-secrets.ts';

const root = join(import.meta.dirname, '..');
const apiDir = join(root, 'apps/api');
const webOut = join(root, 'apps/web/out');
const ENVIRONMENTS = ['', 'preview'] as const; // '' = top-level (production)

const ENV_FILES = [
  '.env',
  '.env.local',
  '.env.production',
  '.dev.vars',
  'apps/api/.env',
  'apps/api/.dev.vars',
  'apps/web/.env',
  'apps/web/.env.local',
  'apps/web/.env.production',
];

function canaryFile(path: string): string {
  const value = () => `zdravka-canary-${randomBytes(12).toString('hex')}`;
  const lines = [
    `ZDRAVKA_CANARY_SECRET=${value()}`,
    `NEXT_PUBLIC_ZDRAVKA_CANARY=${value()}`,
    `BETTER_AUTH_SECRET=${value()}`,
    `DATABASE_URL=postgresql://canary:${value()}@canary.invalid:5432/canary`,
  ];
  return `# Planted by scripts/check-bundle-secrets.ts (${path}); removed after the check.\n${lines.join('\n')}\n`;
}

function filesUnder(dir: string): string[] {
  return readdirSync(dir, { recursive: true, encoding: 'utf8' })
    .map((file) => join(dir, file))
    .filter((path) => statSync(path).isFile());
}

/**
 * Creates the canary file only if nothing exists at `path` — atomically
 * (`wx`), so there is no check-then-write race with a real env file.
 * Returns false when the file already existed.
 */
function plantCanary(path: string, content: string): boolean {
  try {
    writeFileSync(path, content, { flag: 'wx' });
    return true;
  } catch (error) {
    if (error instanceof Error && 'code' in error && error.code === 'EEXIST') return false;
    throw error;
  }
}

function run(command: string, args: string[], cwd: string) {
  execFileSync(command, args, { cwd, stdio: ['ignore', 'ignore', 'inherit'] });
}

const planted: string[] = [];
const markers: Marker[] = [];
const outDirs: string[] = [];
try {
  for (const file of ENV_FILES) {
    const path = join(root, file);
    if (plantCanary(path, canaryFile(file))) planted.push(path);
    markers.push(...secretMarkers(file, readFileSync(path, 'utf8')));
  }

  run('pnpm', ['--filter', '@zdravka/web', 'build'], root);
  for (const env of ENVIRONMENTS) {
    const outDir = mkdtempSync(join(tmpdir(), 'zdravka-bundle-'));
    outDirs.push(outDir);
    run('pnpm', ['exec', 'wrangler', 'deploy', '--dry-run', '--outdir', outDir, `--env=${env}`], apiDir);
  }

  const leaks: Leak[] = [];
  const scanned = [...outDirs.flatMap(filesUnder), ...filesUnder(webOut)];
  for (const path of scanned) {
    const file = relative(root, path);
    if (isEnvFile(basename(path))) leaks.push({ file, what: 'env file in the deploy output' });
    leaks.push(...findLeaks(file, readFileSync(path, 'latin1'), markers));
  }

  console.log(
    `scanned ${scanned.length} files (Worker bundles for ${ENVIRONMENTS.length} environments + static assets) ` +
      `for ${markers.length} secret values from ${ENV_FILES.length} env files (${planted.length} planted canaries)`,
  );
  if (leaks.length > 0) {
    for (const leak of leaks) console.error(`LEAK ${leak.file}: ${leak.what}`);
    process.exitCode = 1;
  } else {
    console.log('no secrets, canaries or env files in the deploy output');
  }
} finally {
  for (const path of planted) rmSync(path, { force: true });
  for (const dir of outDirs) rmSync(dir, { recursive: true, force: true });
}
