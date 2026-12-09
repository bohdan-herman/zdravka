import { ApiRequestError } from '../../api/client';
import { staffApi } from '../../api/staff';
import { wipeDevice } from '../../account/session';
import type { LocalDatabase } from '../../local-db/open-database';
import { describeError } from '../../ui/errors';

export const LAST_MEDIC_TEXT = 'Jste poslední zdravotník tábora. Nejdřív předejte tábor nebo ho ukončete.';

export type DeleteAccountResult = { ok: true } | { ok: false; message: string };

/**
 * *Smazat účet* (US-22): the server refuses the last medic of an open camp
 * (`LAST_MEDIC`); otherwise the account, its sessions and devices go, and the
 * device is wiped. Nothing is wiped while the server has not confirmed.
 */
export async function deleteAccount(database: LocalDatabase): Promise<DeleteAccountResult> {
  try {
    await staffApi.deleteAccount();
  } catch (error) {
    if (error instanceof ApiRequestError && error.code === 'LAST_MEDIC')
      return { ok: false, message: LAST_MEDIC_TEXT };
    return { ok: false, message: describeError(error) };
  }
  await wipeDevice(database);
  return { ok: true };
}
