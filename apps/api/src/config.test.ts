import { env } from 'cloudflare:test';
import { describe, expect, it } from 'vitest';
import { ConfigError, isTurnstileTestSecret, readConfig } from './config.ts';

describe('readConfig', () => {
  it('parses the test bindings', () => {
    expect(readConfig(env).APP_ENV).toBe('development');
  });

  it('rejects a short secret and names the key without its value', () => {
    const weak = 'short-secret';
    const read = () => readConfig({ ...env, BETTER_AUTH_SECRET: weak });
    expect(read).toThrow(ConfigError);
    expect(read).toThrow(/BETTER_AUTH_SECRET/);
    expect(read).not.toThrow(new RegExp(weak));
  });

  it('reads an empty or `off` switchable secret as off (M-3)', () => {
    for (const value of ['', 'off']) {
      const config = readConfig({ ...env, EXPO_ACCESS_TOKEN: value, TURNSTILE_SECRET_KEY: value });
      expect(config.EXPO_ACCESS_TOKEN).toBeUndefined();
      expect(config.TURNSTILE_SECRET_KEY).toBeUndefined();
    }
  });

  it('recognises exactly the three published test secrets', () => {
    for (const prefix of ['1x', '2x', '3x'])
      expect(isTurnstileTestSecret(`${prefix}${'0'.repeat(31)}AA`)).toBe(true);
    expect(isTurnstileTestSecret(`4x${'0'.repeat(31)}AA`)).toBe(false);
    expect(isTurnstileTestSecret(`1x${'0'.repeat(30)}AA`)).toBe(false);
  });

  it('accepts a Turnstile test secret only in development (L-2)', () => {
    const test = '1x0000000000000000000000000000000AA';
    expect(readConfig({ ...env, TURNSTILE_SECRET_KEY: test }).TURNSTILE_SECRET_KEY).toBe(test);
    for (const APP_ENV of ['preview', 'production']) {
      expect(() => readConfig({ ...env, APP_ENV, TURNSTILE_SECRET_KEY: test })).toThrow(
        /TURNSTILE_SECRET_KEY/,
      );
    }
    const real = '0x4AAAAAAAexampleexampleexampleexampleAA';
    expect(readConfig({ ...env, APP_ENV: 'preview', TURNSTILE_SECRET_KEY: real }).TURNSTILE_SECRET_KEY).toBe(
      real,
    );
  });

  it('rejects an unknown environment name', () => {
    expect(() => readConfig({ ...env, APP_ENV: 'staging' })).toThrow(/APP_ENV/);
  });
});
