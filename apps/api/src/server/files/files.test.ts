import { describe, expect, it } from 'vitest';
import { matchesSignature } from './files.ts';

describe('upload magic bytes (T-25)', () => {
  it('accepts only content that matches the declared type', () => {
    const jpeg = new Uint8Array([0xff, 0xd8, 0xff, 0xe0, 0x00]);
    const pdf = new TextEncoder().encode('%PDF-1.7');
    const html = new TextEncoder().encode('<html><script>');
    expect(matchesSignature('image/jpeg', jpeg)).toBe(true);
    expect(matchesSignature('application/pdf', pdf)).toBe(true);
    expect(matchesSignature('image/png', jpeg)).toBe(false);
    expect(matchesSignature('image/jpeg', html)).toBe(false);
    expect(matchesSignature('application/pdf', new Uint8Array([0x25]))).toBe(false);
  });
});
