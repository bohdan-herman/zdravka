import { createHash } from 'node:crypto';
import { COMMON_SECURITY_HEADERS } from '@zdravka/contracts';
import { describe, expect, it } from 'vitest';
import {
  buildHeadersFile,
  inlineScriptHashes,
  MAX_LINE,
  pageCsp,
  routeForHtmlFile,
  TURNSTILE_ORIGIN,
} from './headers.ts';

const sha = (body: string) => `'sha256-${createHash('sha256').update(body, 'utf8').digest('base64')}'`;

describe('inlineScriptHashes', () => {
  it('hashes inline scripts byte-exactly and skips external ones', () => {
    const html =
      '<script src="/theme.js"></script><script id="_R_">self.a=1</script>' +
      '<script>(self.__next_f=self.__next_f||[]).push([0])</script><SCRIPT async src="/x.js"></SCRIPT>';
    expect(inlineScriptHashes(html)).toEqual(
      [sha('self.a=1'), sha('(self.__next_f=self.__next_f||[]).push([0])')].sort(),
    );
  });

  it('ends a script at an end tag with whitespace or attributes before >', () => {
    const html = '<script>self.a=1</script\t\n bar><script>self.b=2</SCRIPT >';
    expect(inlineScriptHashes(html)).toEqual([sha('self.a=1'), sha('self.b=2')].sort());
  });

  it('hashes non-ASCII payloads as UTF-8', () => {
    expect(inlineScriptHashes('<script>"Bobří řeka"</script>')).toEqual([sha('"Bobří řeka"')]);
  });

  it('deduplicates identical scripts', () => {
    expect(inlineScriptHashes('<script>x</script><script>x</script>')).toHaveLength(1);
  });
});

describe('pageCsp', () => {
  it('allows only same-origin scripts plus the given hashes, never unsafe-inline', () => {
    const csp = pageCsp(["'sha256-abc'"]);
    expect(csp).toContain("script-src 'self' 'sha256-abc'");
    expect(csp).toContain("frame-ancestors 'none'");
    expect(csp).toContain("object-src 'none'");
    expect(csp).not.toContain('unsafe-inline');
    expect(csp).not.toContain('unsafe-eval');
  });
});

describe('routeForHtmlFile', () => {
  it.each([
    ['index.html', '/'],
    ['privacy.html', '/privacy'],
    ['f/index.html', '/f/'],
    ['_not-found.html', '/_not-found'],
    ['404.html', null],
  ])('%s → %s', (file, route) => {
    expect(routeForHtmlFile(file)).toBe(route);
  });
});

describe('buildHeadersFile', () => {
  const file = buildHeadersFile([{ route: '/', scriptHashes: ["'sha256-page'"] }], ["'sha256-404'"]);

  it('puts the common security headers and a CSP for every page on every path', () => {
    const [firstRule = ''] = file.split(/\n(?=\S)/);
    expect(firstRule.split('\n')[0]).toBe('/*');
    for (const [name, value] of Object.entries(COMMON_SECURITY_HEADERS)) {
      expect(firstRule).toContain(`  ${name}: ${value}`);
    }
    expect(firstRule).toContain("script-src 'self' 'sha256-404' 'sha256-page'");
  });

  it('replaces the CSP on known pages', () => {
    expect(file).toContain(
      "/\n  ! Content-Security-Policy\n  Content-Security-Policy: default-src 'self'; script-src 'self' 'sha256-page'",
    );
  });

  it('caches hashed build assets for a year and the theme script for a day', () => {
    expect(file).toContain('/_next/static/*\n  Cache-Control: public, max-age=31536000, immutable');
    expect(file).toContain('/theme.js\n  Cache-Control: public, max-age=86400');
  });

  it('refuses a line over the Cloudflare limit', () => {
    const many = Array.from({ length: 60 }, (_, i) => `'sha256-${'x'.repeat(40)}${i}'`);
    expect(() => buildHeadersFile([], many)).toThrow(String(MAX_LINE));
  });
});

describe('third-party origins (M7.2b)', () => {
  it('lets only the landing page load Turnstile, as script and frame', () => {
    const file = buildHeadersFile(
      [
        { route: '/', scriptHashes: [], thirdParty: [TURNSTILE_ORIGIN] },
        { route: '/f', scriptHashes: [] },
      ],
      [],
    );
    expect(pageCsp([], [TURNSTILE_ORIGIN])).toContain(`script-src 'self' ${TURNSTILE_ORIGIN}`);
    expect(pageCsp([], [TURNSTILE_ORIGIN])).toContain(`frame-src ${TURNSTILE_ORIGIN}`);
    const formRule = file.split(/\n(?=\S)/).find((rule) => rule.startsWith('/f\n')) ?? '';
    expect(formRule).not.toContain(TURNSTILE_ORIGIN);
    expect(pageCsp([])).not.toContain('frame-src');
  });
});
