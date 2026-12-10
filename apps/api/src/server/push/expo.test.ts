import { describe, expect, it, vi } from 'vitest';
import { EXPO_PUSH_URL, inboxMessage, sendExpoPush } from './expo.ts';

const token = (n: number) => `ExponentPushToken[abcdefghij${n}]`;

describe('Expo push client (M5.6)', () => {
  it('sends one message per token with the access token and returns dead tokens', async () => {
    const fetcher = vi.fn<typeof fetch>().mockResolvedValue(
      Response.json({
        data: [
          { status: 'ok', id: 'x' },
          { status: 'error', message: 'gone', details: { error: 'DeviceNotRegistered' } },
        ],
      }),
    );
    const result = await sendExpoPush(
      [token(1), token(2)],
      inboxMessage('camp-1'),
      'secret-access-token-123',
      fetcher,
    );
    expect(result).toEqual({ sent: 1, deadTokens: [token(2)] });
    const [url, init] = fetcher.mock.calls[0] ?? [];
    expect(url).toBe(EXPO_PUSH_URL);
    expect(new Headers(init?.headers).get('authorization')).toBe('Bearer secret-access-token-123');
    const body = JSON.parse(typeof init?.body === 'string' ? init.body : '') as {
      to: string;
      body: string;
    }[];
    expect(body.map((m) => m.to)).toEqual([token(1), token(2)]);
  });

  it('never names a child and never throws', async () => {
    expect(JSON.stringify(inboxMessage('c'))).not.toMatch(/[A-Z][a-z]+ [A-Z][a-z]+/);
    const failing = vi.fn<typeof fetch>().mockRejectedValue(new TypeError('network'));
    await expect(
      sendExpoPush([token(1)], inboxMessage('c'), 'secret-access-token-123', failing),
    ).resolves.toEqual({
      sent: 0,
      deadTokens: [],
    });
    expect(await sendExpoPush([], inboxMessage('c'), 'secret-access-token-123', failing)).toEqual({
      sent: 0,
      deadTokens: [],
    });
  });
});
