/**
 * Builds the `_headers` file for the static export (ADR-0002): common security
 * headers for every asset and a Content-Security-Policy per page that allows
 * exactly the inline scripts Next.js wrote into that page, by SHA-256 hash.
 * No 'unsafe-inline', no nonces (impossible without a server).
 *
 * Cloudflare `_headers` limits: 100 rules, 2,000 characters per line.
 */
import { createHash } from 'node:crypto';
import { COMMON_SECURITY_HEADERS } from '@zdravka/contracts';

export const MAX_RULES = 100;
export const MAX_LINE = 2000;

// An end tag may carry whitespace and junk before `>` (`</script\t\n bar>` is valid HTML).
const SCRIPT = /<script\b([^>]*)>([\s\S]*?)<\/script\b[^>]*>/gi;
const HAS_SRC = /\ssrc\s*=/i;

/** CSP `'sha256-…'` sources for every inline `<script>` (one without `src`). */
export function inlineScriptHashes(html: string): string[] {
  const hashes = new Set<string>();
  for (const [, attributes = '', body = ''] of html.matchAll(SCRIPT)) {
    if (HAS_SRC.test(attributes)) continue;
    hashes.add(`'sha256-${createHash('sha256').update(body, 'utf8').digest('base64')}'`);
  }
  return [...hashes].sort();
}

/** Cloudflare Turnstile (M7.2b): its script and its iframe, nothing else. */
export const TURNSTILE_ORIGIN = 'https://challenges.cloudflare.com';

/** Third-party origins a page may load scripts and frames from; every other page gets none. */
export const PAGE_THIRD_PARTY: Readonly<Record<string, readonly string[]>> = { '/': [TURNSTILE_ORIGIN] };

export function pageCsp(scriptHashes: readonly string[], thirdParty: readonly string[] = []): string {
  return [
    "default-src 'self'",
    `script-src 'self' ${[...thirdParty, ...scriptHashes].join(' ')}`.trim(),
    ...(thirdParty.length > 0 ? [`frame-src ${thirdParty.join(' ')}`] : []),
    "style-src 'self'",
    "img-src 'self'",
    "object-src 'none'",
    "base-uri 'none'",
    "form-action 'self'",
    "frame-ancestors 'none'",
  ].join('; ');
}

/** `index.html` → `/`, `privacy.html` → `/privacy`, `a/index.html` → `/a/`; the 404 page has no route. */
export function routeForHtmlFile(relativePath: string): string | null {
  const path = relativePath.replaceAll('\\', '/');
  if (path === '404.html') return null;
  if (path === 'index.html') return '/';
  if (path.endsWith('/index.html')) return `/${path.slice(0, -'index.html'.length)}`;
  return `/${path.slice(0, -'.html'.length)}`;
}

export type Page = { route: string; scriptHashes: readonly string[]; thirdParty?: readonly string[] };

/**
 * The 404 page can be served at any path, so `/*` carries a CSP that allows the
 * inline scripts of every page (the union). Each known page then detaches it
 * and sets its own, tighter CSP. Should a runtime keep both policies (local
 * `wrangler dev` does), the browser enforces the intersection — which is the
 * page's own policy, because it is a subset of the union.
 */
export function buildHeadersFile(pages: readonly Page[], notFoundScriptHashes: readonly string[]): string {
  const rules: string[][] = [
    [
      '/*',
      ...Object.entries(COMMON_SECURITY_HEADERS).map(([name, value]) => `${name}: ${value}`),
      `Content-Security-Policy: ${pageCsp(
        union([notFoundScriptHashes, ...pages.map((p) => p.scriptHashes)]),
        union(pages.map((p) => p.thirdParty ?? [])),
      )}`,
    ],
    ['/_next/static/*', 'Cache-Control: public, max-age=31536000, immutable'],
    // Render-blocking but not content-hashed: cache it for a day so repeat visits skip the network.
    ['/theme.js', 'Cache-Control: public, max-age=86400'],
    ...[...pages]
      .sort((a, b) => a.route.localeCompare(b.route))
      .map((page) => [
        page.route,
        '! Content-Security-Policy',
        `Content-Security-Policy: ${pageCsp(page.scriptHashes, page.thirdParty)}`,
      ]),
  ];
  if (rules.length > MAX_RULES)
    throw new Error(`_headers has ${rules.length} rules; Cloudflare allows ${MAX_RULES}`);

  const text = rules
    .map(([pattern, ...headers]) => [pattern, ...headers.map((h) => `  ${h}`)].join('\n'))
    .join('\n');
  const tooLong = text.split('\n').find((line) => line.length > MAX_LINE);
  if (tooLong) throw new Error(`_headers line longer than ${MAX_LINE} characters: ${tooLong.slice(0, 60)}…`);
  return `${text}\n`;
}

function union(lists: readonly (readonly string[])[]): string[] {
  return [...new Set(lists.flat())].sort();
}
