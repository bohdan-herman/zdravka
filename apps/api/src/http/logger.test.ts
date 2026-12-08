import { describe, expect, it } from 'vitest';
import { toLogLine } from './logger.ts';

describe('toLogLine', () => {
  it('keeps only allow-listed fields', () => {
    const line = toLogLine('info', {
      event: 'request',
      requestId: 'r-1',
      status: 200,
      authorization: 'Bearer secret-token',
      token: 'abc',
      email: 'someone@example.com',
      ip: '203.0.113.7',
      name: 'Tomáš Novák',
      body: '{"allergies":"peanuts"}',
    });
    expect(JSON.parse(line)).toEqual({ level: 'info', event: 'request', requestId: 'r-1', status: 200 });
  });

  it('drops objects and arrays even under an allowed key', () => {
    const line = toLogLine('error', {
      event: 'x',
      errorCode: { detail: 'Key (email)=(a@b.c)' },
      count: [1, 2],
    });
    expect(JSON.parse(line)).toEqual({ level: 'error', event: 'x' });
  });

  it('drops non-finite numbers and truncates long strings', () => {
    const parsed = JSON.parse(toLogLine('warn', { durationMs: Number.NaN, route: 'x'.repeat(500) })) as {
      route: string;
      durationMs?: number;
    };
    expect(parsed.durationMs).toBeUndefined();
    expect(parsed.route).toHaveLength(120);
  });
});
