import { PullResponse, PushResponse } from '@zdravka/contracts';
import { SyncHttpError, type SyncTransport } from '@zdravka/domain';
import { ApiRequestError, requestJson } from '../api/client';

async function mapErrors<T>(call: () => Promise<T>): Promise<T> {
  try {
    return await call();
  } catch (error) {
    if (error instanceof ApiRequestError) throw new SyncHttpError(error.status, error.code);
    throw error;
  }
}

/** The staff API as the sync engine's transport; answers are parsed with the shared contracts. */
export const apiTransport: SyncTransport = {
  push: (request) =>
    mapErrors(() => requestJson('/api/v1/sync/push', PushResponse, { method: 'POST', body: request })),
  pull: ({ campId, cursor, epoch }) =>
    mapErrors(() =>
      requestJson(
        `/api/v1/sync/pull?campId=${encodeURIComponent(campId)}&cursor=${cursor}&epoch=${epoch}`,
        PullResponse,
      ),
    ),
};
