import { describe, expect, it, vi } from 'vitest';
import { TURNSTILE_ACTION, verifyTurnstile } from './turnstile.ts';

const answer = (body: unknown, status = 200) =>
  vi.fn<typeof fetch>().mockResolvedValue(new Response(JSON.stringify(body), { status }));

const input = { secret: 's', token: 't', expectedHostname: 'zdravka.example', strict: true };

describe('Turnstile siteverify (M7.2b, T-42)', () => {
  it('accepts a success for the right hostname and action', async () => {
    const fetchImpl = answer({ success: true, hostname: 'zdravka.example', action: TURNSTILE_ACTION });
    expect(await verifyTurnstile(input, fetchImpl)).toBe(true);
    const sent = fetchImpl.mock.calls[0]?.[1]?.body;
    const body = JSON.parse(typeof sent === 'string' ? sent : '{}') as Record<string, string>;
    expect(body.response).toBe('t');
    expect(body).not.toHaveProperty('remoteip');
  });

  it('rejects failures, replays, other hostnames and network errors', async () => {
    expect(
      await verifyTurnstile(input, answer({ success: false, 'error-codes': ['timeout-or-duplicate'] })),
    ).toBe(false);
    expect(
      await verifyTurnstile(
        input,
        answer({ success: true, hostname: 'evil.example', action: TURNSTILE_ACTION }),
      ),
    ).toBe(false);
    expect(
      await verifyTurnstile(input, answer({ success: true, hostname: 'zdravka.example', action: 'other' })),
    ).toBe(false);
    expect(await verifyTurnstile(input, answer({}, 500))).toBe(false);
    expect(
      await verifyTurnstile(input, vi.fn<typeof fetch>().mockRejectedValue(new TypeError('offline'))),
    ).toBe(false);
  });

  it('with test keys (not strict) needs only success', async () => {
    expect(
      await verifyTurnstile({ ...input, strict: false }, answer({ success: true, hostname: 'example.com' })),
    ).toBe(true);
  });

  it('logs why a check failed, with Cloudflare error codes and never the token or secret', async () => {
    const warn = vi.spyOn(console, 'warn').mockImplementation(() => undefined);
    const secretInput = { ...input, secret: 'secret-value-123', token: 'token-value-456' };
    await verifyTurnstile(secretInput, answer({ success: false, 'error-codes': ['invalid-input-response'] }));
    await verifyTurnstile(
      secretInput,
      answer({ success: true, hostname: 'other.example', action: TURNSTILE_ACTION }),
    );
    const lines = warn.mock.calls.map((call) => String(call[0]));
    warn.mockRestore();
    expect(lines[0]).toContain('turnstile_failed');
    expect(lines[0]).toContain('invalid-input-response');
    expect(lines[1]).toContain('mismatch');
    for (const line of lines) {
      expect(line).not.toContain('secret-value-123');
      expect(line).not.toContain('token-value-456');
    }
  });
});
