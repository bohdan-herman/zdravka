import { describe, expect, it } from 'vitest';
import { siteKeyFor } from './turnstile-key.ts';

describe('siteKeyFor', () => {
  it('gives the deployed hosts the real widget key', () => {
    expect(siteKeyFor('zdravka-preview.bohdan-herman.workers.dev')).toBe('0x4AAAAAAGnjNHTmOXKcVncG');
    expect(siteKeyFor('zdravka.bohdan-herman.workers.dev')).toBe('0x4AAAAAAGnjNHTmOXKcVncG');
  });

  it("gives every other host Cloudflare's always-pass test key", () => {
    expect(siteKeyFor('localhost')).toBe('1x00000000000000000000AA');
    expect(siteKeyFor('127.0.0.1')).toBe('1x00000000000000000000AA');
    expect(siteKeyFor('evil.example')).toBe('1x00000000000000000000AA');
  });
});
