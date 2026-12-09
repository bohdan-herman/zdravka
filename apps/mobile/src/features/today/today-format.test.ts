import { describe, expect, it } from '@jest/globals';
import { recordedToast, todaySubtitle } from './today-format';

const camp = { name: 'Bobří řeka 2026', startsOn: '2026-07-12', endsOn: '2026-07-25' };

describe('Dnes texts (A1)', () => {
  it('counts the camp day only during the camp', () => {
    expect(todaySubtitle('2026-07-17', camp)).toBe('pá\u00a017.\u00a07. · den 6 ze 14 · Bobří řeka 2026');
    expect(todaySubtitle('2026-07-26', camp)).toBe('ne\u00a026.\u00a07. · Bobří řeka 2026');
  });

  it('names the outcome and the child in the undo toast', () => {
    expect(recordedToast('given', 'Matyáš Procházka')).toBe('Podáno · Matyáš Procházka');
  });
});
