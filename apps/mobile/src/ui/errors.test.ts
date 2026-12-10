import { describe, expect, it } from '@jest/globals';
import { ApiRequestError, NetworkError, SignUpQuotaError } from '../api/client';
import { describeError, QUOTA_TEXT, SIGN_UP_QUOTA_TEXT } from './errors';

describe('describeError', () => {
  // Security review M-2: the daily limits on camps and demos say when to come back.
  it('names the daily limit for camps and demos', () => {
    const quota = new ApiRequestError(429, 'quota_exceeded');
    expect(describeError(quota, 'camp')).toBe(QUOTA_TEXT.camp);
    expect(describeError(quota, 'demo')).toBe('Ukázek je dnes moc. Zkuste to zítra.');
    expect(describeError(quota)).toBe('Dnes jste založili příliš mnoho táborů. Zkuste to zítra.');
  });

  it('names the network limit on new accounts whatever the screen (N-2)', () => {
    expect(describeError(new SignUpQuotaError(), 'camp')).toBe(SIGN_UP_QUOTA_TEXT);
    expect(describeError(new SignUpQuotaError())).toMatch(/nových účtů/);
  });

  it('keeps the generic texts for other failures', () => {
    expect(describeError(new ApiRequestError(429))).toMatch(/Příliš mnoho pokusů/);
    expect(describeError(new NetworkError())).toMatch(/offline/);
    expect(describeError(new ApiRequestError(500))).toMatch(/Server teď nefunguje/);
  });
});
