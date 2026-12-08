import { env } from 'cloudflare:test';
import { describe, expect, it } from 'vitest';
import { ConfigError, readConfig } from './config.ts';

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

  it('rejects an unknown environment name', () => {
    expect(() => readConfig({ ...env, APP_ENV: 'staging' })).toThrow(/APP_ENV/);
  });
});
