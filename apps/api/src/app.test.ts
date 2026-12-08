import { ApiErrorBody, HealthResponse } from '@zdravka/contracts';
import { SELF } from 'cloudflare:test';
import { describe, expect, it } from 'vitest';
import { MAX_JSON_BODY_BYTES } from './app.ts';
import { API_SECURITY_HEADERS } from './http/security-headers.ts';

const BASE = 'http://localhost:8787';
const UUID = /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/;

function expectSecurityHeaders(res: Response) {
  for (const [name, value] of Object.entries(API_SECURITY_HEADERS)) {
    expect(res.headers.get(name), name).toBe(value);
  }
  expect(res.headers.get('X-Request-Id')).toMatch(UUID);
}

describe('GET /api/v1/health', () => {
  it('answers the health contract with security headers', async () => {
    const res = await SELF.fetch(`${BASE}/api/v1/health`);
    expect(res.status).toBe(200);
    expect(HealthResponse.parse(await res.json()).ok).toBe(true);
    expectSecurityHeaders(res);
  });

  it('ignores a client-supplied request id', async () => {
    const res = await SELF.fetch(`${BASE}/api/v1/health`, { headers: { 'X-Request-Id': 'attacker-chosen' } });
    expect(res.headers.get('X-Request-Id')).toMatch(UUID);
  });
});

describe('error envelope', () => {
  it('answers unknown API routes with 404 not_found', async () => {
    const res = await SELF.fetch(`${BASE}/api/v1/does-not-exist`);
    expect(res.status).toBe(404);
    expect(ApiErrorBody.parse(await res.json()).error.code).toBe('not_found');
    expectSecurityHeaders(res);
  });

  it('rejects bodies over the JSON limit with 413 before any route runs', async () => {
    const res = await SELF.fetch(`${BASE}/api/v1/health`, {
      method: 'POST',
      headers: { 'content-type': 'application/json' },
      body: 'x'.repeat(MAX_JSON_BODY_BYTES + 1),
    });
    expect(res.status).toBe(413);
    expect(ApiErrorBody.parse(await res.json()).error.code).toBe('payload_too_large');
  });
});
