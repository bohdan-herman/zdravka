import { describe, expect, it } from 'vitest';
import { pathLength, signatureLongEnough } from './signature.ts';

describe('signature pad validation (03 § Signature pad)', () => {
  const line = (length: number, y = 0) => [
    { x: 0, y },
    { x: length, y },
  ];

  it('needs two strokes and 40 px of path', () => {
    expect(pathLength([line(30), line(15)])).toBe(45);
    expect(signatureLongEnough([line(30), line(15)])).toBe(true);
    expect(signatureLongEnough([line(100)])).toBe(false);
    expect(signatureLongEnough([line(10), line(10)])).toBe(false);
    expect(signatureLongEnough([])).toBe(false);
  });
});
