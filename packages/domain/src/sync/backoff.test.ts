import { describe, expect, it } from 'vitest';
import { BACKOFF_MAX_MS, BACKOFF_MIN_MS, backoffDelay } from './backoff.ts';

describe('backoffDelay', () => {
  it('grows from about 2 s to at most 5 min', () => {
    expect(backoffDelay(1, 1)).toBe(BACKOFF_MIN_MS);
    expect(backoffDelay(3, 1)).toBe(BACKOFF_MIN_MS * 4);
    expect(backoffDelay(30, 1)).toBe(BACKOFF_MAX_MS);
  });

  it('never retries sooner than 1 s, whatever the jitter', () => {
    for (const attempt of [1, 2, 10]) expect(backoffDelay(attempt, 0)).toBe(BACKOFF_MIN_MS / 2);
  });
});
