import { ApiErrorBody } from '@zdravka/contracts';
import { createExecutionContext, env } from 'cloudflare:test';
import { Hono } from 'hono';
import { afterEach, describe, expect, it, vi } from 'vitest';
import { Prisma } from '../generated/prisma/client.ts';
import { ApiError, notFound, onError } from './errors.ts';
import { requestId } from './request-id.ts';
import type { AppEnv } from './types.ts';

function appThrowing(error: unknown) {
  return new Hono<AppEnv>()
    .use(requestId)
    .get('/boom', () => {
      throw error;
    })
    .notFound(notFound)
    .onError(onError);
}

async function call(app: Hono<AppEnv>) {
  const res = await app.request('/boom', {}, env, createExecutionContext());
  return { res, text: await res.text() };
}

describe('onError', () => {
  afterEach(() => vi.restoreAllMocks());

  it('maps an ApiError to its status and code', async () => {
    const { res, text } = await call(appThrowing(new ApiError(403, 'forbidden', 'Medics only')));
    expect(res.status).toBe(403);
    expect(ApiErrorBody.parse(JSON.parse(text))).toEqual({
      error: { code: 'forbidden', message: 'Medics only' },
    });
  });

  it('hides unexpected errors: generic 500, no message or stack in the body or the log', async () => {
    const logged = vi.spyOn(console, 'error').mockImplementation(() => undefined);
    const secret = 'duplicate key value violates unique constraint: Key (email)=(petra@example.com)';
    const error = Object.assign(new Error(secret), { code: '23505' });

    const { res, text } = await call(appThrowing(error));

    expect(res.status).toBe(500);
    expect(JSON.parse(text)).toEqual({ error: { code: 'internal', message: 'Internal error' } });
    expect(text).not.toContain('petra');
    expect(text).not.toContain('at ');
    const line = logged.mock.calls.map((args) => String(args[0])).join('\n');
    expect(line).toContain('"errorCode":"23505"');
    expect(line).not.toContain('petra');
  });

  it('answers a timed-out transaction (P2028) with a retryable 503, not 500', async () => {
    vi.spyOn(console, 'warn').mockImplementation(() => undefined);
    const error = new Prisma.PrismaClientKnownRequestError('Transaction already closed', {
      code: 'P2028',
      clientVersion: '7',
    });

    const { res, text } = await call(appThrowing(error));

    expect(res.status).toBe(503);
    expect(JSON.parse(text)).toEqual({ error: { code: 'unavailable', message: 'Try again shortly' } });
  });
});
