import { describe, expect, it } from 'vitest';
import { ApiErrorBody, CreateCampRequest, HealthResponse } from './index.ts';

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

describe('CreateCampRequest time zone (L-6)', () => {
  const camp = {
    id: '0190f5a4-0000-7000-8000-000000000001',
    name: 'Bobří řeka 2026',
    startsOn: '2026-07-11',
    endsOn: '2026-07-25',
  };

  it('accepts a zone Intl knows and defaults to Prague', () => {
    expect(CreateCampRequest.parse(camp).timezone).toBe('Europe/Prague');
    expect(CreateCampRequest.parse({ ...camp, timezone: 'America/Argentina/Buenos_Aires' }).timezone).toBe(
      'America/Argentina/Buenos_Aires',
    );
  });

  it('rejects a well-formed but unknown zone', () => {
    expect(CreateCampRequest.safeParse({ ...camp, timezone: 'Foo/Bar' }).success).toBe(false);
  });
});

describe('ApiErrorBody attemptsLeft (H-2)', () => {
  it('carries the attempts left on a birth-date mismatch', () => {
    const body = { error: { code: 'birth_date_mismatch', message: 'x', attemptsLeft: 3 } };
    expect(ApiErrorBody.parse(body)).toEqual(body);
  });
});
