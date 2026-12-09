import { describe, expect, it } from '@jest/globals';
import { checksLine } from './tick-format';

describe('tick consequence line (A5)', () => {
  it('names both checks and sends late ones to the report', () => {
    expect(checksLine('2026-07-17T05:44:00.000Z', 'Europe/Prague', '2026-07-25')).toBe(
      'Kontroly po 20. 7. a pá 31. 7. (po táboře → zpráva rodičům)',
    );
    expect(checksLine('2026-07-02T05:44:00.000Z', 'Europe/Prague', '2026-07-25')).toBe(
      'Kontroly ne 5. 7. a čt 16. 7.',
    );
  });
});
