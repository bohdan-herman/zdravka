import { afterEach, beforeEach, describe, expect, it, jest } from '@jest/globals';
import { fetchHealth, fetchSessionUser, signInAnonymously } from './client';
import { readSessionToken, saveSessionToken } from './session-store';

jest.mock('./session-store', () => ({
  readSessionToken: jest.fn(),
  saveSessionToken: jest.fn(async () => undefined),
}));

const BASE = 'https://api.example.dev';
const USER_ID = '0193f0a0-0000-7000-8000-00000000000a';

function json(body: unknown, init: ResponseInit = {}) {
  return new Response(JSON.stringify(body), { status: 200, ...init });
}

describe('API client', () => {
  let fetchMock: jest.Spied<typeof fetch>;
  beforeEach(() => {
    fetchMock = jest.spyOn(globalThis, 'fetch');
  });
  afterEach(() => {
    jest.restoreAllMocks();
    jest.resetAllMocks();
  });

  it('parses the health contract and rejects anything else', async () => {
    fetchMock.mockResolvedValueOnce(json({ ok: true, version: '0.1.0' }));
    await expect(fetchHealth(BASE)).resolves.toEqual({ ok: true, version: '0.1.0' });

    fetchMock.mockResolvedValueOnce(json({ ok: true, version: '0.1.0', debug: 'x' }));
    await expect(fetchHealth(BASE)).rejects.toThrow();
  });

  it('stores the bearer token from set-auth-token after anonymous sign-in', async () => {
    fetchMock.mockResolvedValueOnce(
      json(
        { token: 'raw', user: { id: USER_ID, isAnonymous: true } },
        { headers: { 'set-auth-token': 'tok.sig' } },
      ),
    );

    await expect(signInAnonymously(BASE)).resolves.toEqual({ userId: USER_ID });
    expect(saveSessionToken).toHaveBeenCalledWith('tok.sig');
    expect(fetchMock).toHaveBeenCalledWith(
      `${BASE}/api/auth/sign-in/anonymous`,
      expect.objectContaining({ method: 'POST' }),
    );
  });

  it('fails sign-in without a token header and stores nothing', async () => {
    fetchMock.mockResolvedValueOnce(json({ user: { id: USER_ID, isAnonymous: true } }));
    await expect(signInAnonymously(BASE)).rejects.toThrow('session token');
    expect(saveSessionToken).not.toHaveBeenCalled();
  });

  it('turns an HTTP error into ApiRequestError', async () => {
    fetchMock.mockResolvedValueOnce(json({ error: { code: 'rate_limited', message: 'x' } }, { status: 429 }));
    await expect(signInAnonymously(BASE)).rejects.toMatchObject({ name: 'ApiRequestError', status: 429 });
  });

  it('sends the stored token as a bearer token', async () => {
    jest.mocked(readSessionToken).mockResolvedValueOnce('tok.sig');
    fetchMock.mockResolvedValueOnce(json({ user: { id: USER_ID }, session: {} }));

    await expect(fetchSessionUser(BASE)).resolves.toEqual({ userId: USER_ID });
    expect(fetchMock).toHaveBeenCalledWith(
      `${BASE}/api/auth/get-session`,
      expect.objectContaining({ headers: { authorization: 'Bearer tok.sig' } }),
    );
  });

  it('does not call the server without a stored token', async () => {
    jest.mocked(readSessionToken).mockResolvedValueOnce(null);
    await expect(fetchSessionUser(BASE)).resolves.toBeNull();
    expect(fetchMock).not.toHaveBeenCalled();
  });
});
