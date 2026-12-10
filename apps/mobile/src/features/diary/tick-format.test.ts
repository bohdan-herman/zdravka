import { describe, expect, it } from '@jest/globals';
import { checksLine } from './tick-format';

describe('tick consequence line (A5)', () => {
  it('names both checks and sends late ones to the report', () => {
    expect(checksLine('2026-07-17T05:44:00.000Z', 'Europe/Prague', '2026-07-25')).toBe(
      'Kontroly po\u00a020.\u00a07. a pá\u00a031.\u00a07. (po táboře → zpráva rodičům)',
    );
    expect(checksLine('2026-07-02T05:44:00.000Z', 'Europe/Prague', '2026-07-25')).toBe(
      'Kontroly ne\u00a05.\u00a07. a čt\u00a016.\u00a07.',
    );
  });
});
