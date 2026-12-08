import { describe, expect, it } from '@jest/globals';
import { readApiBaseUrl } from './config';

describe('readApiBaseUrl', () => {
  it('accepts https and drops a trailing slash', () => {
    expect(readApiBaseUrl('https://zdravka-preview.example.dev/', false)).toBe(
      'https://zdravka-preview.example.dev',
    );
  });

  it('accepts plain http only in development (local Worker on the LAN)', () => {
    expect(readApiBaseUrl('http://192.168.1.20:8787', true)).toBe('http://192.168.1.20:8787');
    expect(() => readApiBaseUrl('http://192.168.1.20:8787', false)).toThrow('https');
  });

  it('rejects a missing or non-http URL', () => {
    expect(() => readApiBaseUrl(undefined, true)).toThrow();
    expect(() => readApiBaseUrl('javascript:alert(1)', true)).toThrow();
  });
});
