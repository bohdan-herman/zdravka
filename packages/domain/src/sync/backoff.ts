/** Retry delays for a failed sync (ADR-0008): 2 s doubling to 5 min, with full jitter. */
export const BACKOFF_MIN_MS = 2_000;
export const BACKOFF_MAX_MS = 5 * 60_000;

/**
 * Delay before retry number `attempt` (1-based). `random` is in [0, 1);
 * full jitter spreads phones that lost signal together.
 */
export function backoffDelay(attempt: number, random: number): number {
  const ceiling = Math.min(BACKOFF_MAX_MS, BACKOFF_MIN_MS * 2 ** Math.max(0, attempt - 1));
  return Math.round(BACKOFF_MIN_MS / 2 + random * (ceiling - BACKOFF_MIN_MS / 2));
}
