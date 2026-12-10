import { afterEach, beforeEach, describe, expect, it, jest } from '@jest/globals';
import {
  ApiRequestError,
  fetchHealth,
  fetchSessionUser,
  NetworkError,
  requestJson,
  signInAnonymously,
  SignUpQuotaError,
} from './client';
import { CampListResponse } from '@zdravka/contracts';
import { readSessionToken, saveSessionToken } from './session-store';

jest.mock('./session-store', () => ({
  readSessionToken: jest.fn(),
  saveSessionToken: jest.fn(async () => undefined),
}));

jest.mock('./config', () => ({ readApiBaseUrl: () => 'https://api.example.dev' }));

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

    await expect(signInAnonymously()).resolves.toEqual({ userId: USER_ID });
    expect(saveSessionToken).toHaveBeenCalledWith('tok.sig');
    expect(fetchMock).toHaveBeenCalledWith(
      `${BASE}/api/auth/sign-in/anonymous`,
      expect.objectContaining({ method: 'POST' }),
    );
  });

  it('fails sign-in without a token header and stores nothing', async () => {
    fetchMock.mockResolvedValueOnce(json({ user: { id: USER_ID, isAnonymous: true } }));
    await expect(signInAnonymously()).rejects.toThrow('session token');
    expect(saveSessionToken).not.toHaveBeenCalled();
  });

  it('turns an HTTP error into ApiRequestError', async () => {
    fetchMock.mockResolvedValueOnce(json({ error: { code: 'rate_limited', message: 'x' } }, { status: 429 }));
    await expect(signInAnonymously()).rejects.toMatchObject({ name: 'ApiRequestError', status: 429 });
  });

  it('tells a refused new account (network quota, N-2) apart from other 429s', async () => {
    fetchMock.mockResolvedValueOnce(
      json({ error: { code: 'quota_exceeded', message: 'x' } }, { status: 429 }),
    );
    await expect(signInAnonymously()).rejects.toBeInstanceOf(SignUpQuotaError);
    expect(saveSessionToken).not.toHaveBeenCalled();
  });

  it('sends the stored token as a bearer token', async () => {
    jest.mocked(readSessionToken).mockResolvedValueOnce('tok.sig');
    fetchMock.mockResolvedValueOnce(json({ user: { id: USER_ID }, session: {} }));

    await expect(fetchSessionUser()).resolves.toEqual({ userId: USER_ID });
    expect(fetchMock).toHaveBeenCalledWith(
      `${BASE}/api/auth/get-session`,
      expect.objectContaining({ headers: { authorization: 'Bearer tok.sig' } }),
    );
  });

  it('keeps the stable error code of an API error', async () => {
    fetchMock.mockResolvedValueOnce(json({ error: { code: 'last_medic', message: 'x' } }, { status: 409 }));
    await expect(requestJson('/api/v1/camps', CampListResponse)).rejects.toEqual(
      new ApiRequestError(409, 'last_medic'),
    );
  });

  it('keeps Better Auth error codes too', async () => {
    fetchMock.mockResolvedValueOnce(json({ code: 'LAST_MEDIC', message: 'x' }, { status: 409 }));
    await expect(requestJson('/api/auth/delete-user', CampListResponse)).rejects.toMatchObject({
      code: 'LAST_MEDIC',
    });
  });

  it('reports no answer at all as a NetworkError', async () => {
    fetchMock.mockRejectedValueOnce(new TypeError('Network request failed'));
    await expect(requestJson('/api/v1/camps', CampListResponse)).rejects.toBeInstanceOf(NetworkError);
  });

  it('rejects an answer that does not match the contract', async () => {
    fetchMock.mockResolvedValueOnce(json({ camps: [{ id: 'not-a-uuid' }] }));
    await expect(requestJson('/api/v1/camps', CampListResponse)).rejects.toThrow();
  });

  it('does not call the server without a stored token', async () => {
    jest.mocked(readSessionToken).mockResolvedValueOnce(null);
    await expect(fetchSessionUser()).resolves.toBeNull();
    expect(fetchMock).not.toHaveBeenCalled();
  });
});
