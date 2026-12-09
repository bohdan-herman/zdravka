import { z } from 'zod';
import { log } from '../../http/logger.ts';

/** Expo Push API (ADR-0009): FCM for the Android build; iOS has no remote push in the MVP. */
export const EXPO_PUSH_URL = 'https://exp.host/--/api/v2/push/send';

/** What a push says: never a name or a health detail (T-04). */
export type PushMessage = {
  title: string;
  body: string;
  data: { type: 'inbox.new' | 'sync.hint'; campId: string };
};

const Ticket = z.union([
  z.object({ status: z.literal('ok'), id: z.string() }).loose(),
  z
    .object({
      status: z.literal('error'),
      details: z.object({ error: z.string().optional() }).loose().optional(),
    })
    .loose(),
]);
const PushResponse = z.object({ data: z.array(Ticket) }).loose();

export type PushResult = { sent: number; deadTokens: string[] };

/**
 * Sends one message to each token. Push is a hint: failures are logged by
 * class only and never fail the request that triggered them. Tokens Expo
 * reports as `DeviceNotRegistered` are returned for cleanup.
 */
export async function sendExpoPush(
  tokens: readonly string[],
  message: PushMessage,
  accessToken: string,
  fetcher: typeof fetch = fetch,
): Promise<PushResult> {
  if (tokens.length === 0) return { sent: 0, deadTokens: [] };
  const body = tokens.map((to) => ({ to, ...message, channelId: 'inbox', priority: 'high' }));
  try {
    const response = await fetcher(EXPO_PUSH_URL, {
      method: 'POST',
      headers: {
        accept: 'application/json',
        'content-type': 'application/json',
        authorization: `Bearer ${accessToken}`,
      },
      body: JSON.stringify(body),
    });
    if (!response.ok) {
      log('warn', { event: 'push.failed', errorCode: String(response.status) });
      return { sent: 0, deadTokens: [] };
    }
    const parsed = PushResponse.safeParse(await response.json());
    if (!parsed.success) {
      log('warn', { event: 'push.failed', errorCode: 'bad_response' });
      return { sent: 0, deadTokens: [] };
    }
    const deadTokens = parsed.data.data.flatMap((ticket, index) =>
      ticket.status === 'error' && ticket.details?.error === 'DeviceNotRegistered'
        ? [tokens[index] ?? '']
        : [],
    );
    return {
      sent: parsed.data.data.filter((ticket) => ticket.status === 'ok').length,
      deadTokens: deadTokens.filter(Boolean),
    };
  } catch (error) {
    log('warn', { event: 'push.failed', errorName: error instanceof Error ? error.name : 'unknown' });
    return { sent: 0, deadTokens: [] };
  }
}

/** *Došlé*: the lock screen shows that something came, not from whom (T-04). */
export function inboxMessage(campId: string): PushMessage {
  return { title: 'Došlé', body: 'Nový formulář od rodičů', data: { type: 'inbox.new', campId } };
}
