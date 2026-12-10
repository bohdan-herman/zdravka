import { describe, expect, it } from 'vitest';
import { scaledSize } from './image.ts';

describe('photo compression size (M5.2)', () => {
  it('keeps the aspect ratio and never enlarges', () => {
    expect(scaledSize(4032, 3024)).toEqual({ width: 1600, height: 1200 });
    expect(scaledSize(3024, 4032)).toEqual({ width: 1200, height: 1600 });
    expect(scaledSize(800, 600)).toEqual({ width: 800, height: 600 });
  });
});
