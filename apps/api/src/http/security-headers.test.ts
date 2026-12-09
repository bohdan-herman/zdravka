import { Hono } from 'hono';
import { describe, expect, it } from 'vitest';
import { securityHeaders } from './security-headers.ts';
import type { AppEnv } from './types.ts';

function appSending(cacheControl: string | null) {
  const app = new Hono<AppEnv>();
  app.use('*', securityHeaders);
  app.get('/', (c) => {
    if (cacheControl !== null) c.header('Cache-Control', cacheControl);
    return c.text('x');
  });
  return app;
}

describe('securityHeaders', () => {
  it('keeps a route policy that already forbids storing', async () => {
    const res = await appSending('private, no-store').request('/');
    expect(res.headers.get('Cache-Control')).toBe('private, no-store');
  });

  it('sandboxes every API response and forbids framing it (L-1)', async () => {
    const csp = (await appSending(null).request('/')).headers.get('Content-Security-Policy') ?? '';
    expect(csp.split(';').map((part) => part.trim())).toEqual(
      expect.arrayContaining(["default-src 'none'", "frame-ancestors 'none'", 'sandbox']),
    );
  });

  it('replaces a missing or cacheable policy with no-store', async () => {
    for (const sent of [null, 'public, max-age=3600', 'private, max-age=60', 'no-store-ish']) {
      const res = await appSending(sent).request('/');
      expect(res.headers.get('Cache-Control'), String(sent)).toBe('no-store');
    }
  });
});
