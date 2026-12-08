import { describe, expect, it } from 'vitest';
import { ApiErrorBody, HealthResponse } from './index.ts';

describe('HealthResponse', () => {
  it('accepts the documented shape', () => {
    expect(HealthResponse.parse({ ok: true, version: '0.1.0' })).toEqual({ ok: true, version: '0.1.0' });
  });

  it('rejects unknown keys so the server cannot leak extra fields', () => {
    expect(HealthResponse.safeParse({ ok: true, version: '0.1.0', db: 'up' }).success).toBe(false);
  });
});

describe('ApiErrorBody', () => {
  it('accepts a known code', () => {
    const body = { error: { code: 'not_found', message: 'Not found' } };
    expect(ApiErrorBody.parse(body)).toEqual(body);
  });

  it('rejects an unknown code', () => {
    expect(ApiErrorBody.safeParse({ error: { code: 'teapot', message: 'x' } }).success).toBe(false);
  });

  it('rejects a stack trace smuggled next to the message', () => {
    const body = { error: { code: 'internal', message: 'x', stack: 'at foo()' } };
    expect(ApiErrorBody.safeParse(body).success).toBe(false);
  });
});
