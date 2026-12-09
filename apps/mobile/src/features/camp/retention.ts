import { addDays } from '@zdravka/domain';

/** ADR-0012 § 8: a camp leaves the device 14 days after it ends. */
export const WIPE_AFTER_END_DAYS = 14;

/**
 * Wipe only with an empty outbox (nothing would be lost); otherwise the
 * app keeps asking to sync first. `pending` is null until the outbox count
 * has been read, so an unknown count never wipes.
 */
export function shouldWipeEndedCamp(endsOn: string, today: string, pending: number | null): boolean {
  return pending === 0 && today >= addDays(endsOn, WIPE_AFTER_END_DAYS);
}
