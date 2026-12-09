import { describe, expect, it } from '@jest/globals';
import { linkStatus, shareMessage } from './link-status';

const link = {
  createdAt: '2026-07-08T10:00:00Z',
  lastUsedAt: '2026-07-09T18:00:00Z',
  revokedAt: null,
  expiresAt: '2027-01-25T00:00:00Z',
};
const now = new Date('2026-07-10T08:00:00Z');

describe('parent link status (A10)', () => {
  it('summarises what the parent did', () => {
    const text = linkStatus({ link, questionnaireAt: '2026-07-09T18:05:00Z', declarationAt: null }, now);
    expect(text).toMatch(
      /^Vytvořeno 8\.\u00a07\.\u00a02026 · otevřeno 9\.\u00a07\.\u00a02026 · dotazník vyplněn$/,
    );
    expect(
      linkStatus(
        { link: { ...link, revokedAt: '2026-07-09T00:00:00Z' }, questionnaireAt: null, declarationAt: null },
        now,
      ),
    ).toBe('Odkaz zatím nemá.');
    expect(linkStatus({ link: null, questionnaireAt: null, declarationAt: null }, now)).toBe(
      'Odkaz zatím nemá.',
    );
  });

  it('says when the report is locked for the link (H-2)', () => {
    const text = linkStatus(
      {
        link: { ...link, reportLockedAt: '2026-07-26T10:00:00Z' },
        questionnaireAt: null,
        declarationAt: null,
      },
      now,
    );
    expect(text).toMatch(/ · zpráva zamčená$/);
  });

  it('shares the link with a first name only', () => {
    expect(shareMessage('Tomáš', 'Bobří řeka 2026', 'https://x/f#t=abc')).toContain(
      'pro Tomáš (Bobří řeka 2026)',
    );
  });
});
