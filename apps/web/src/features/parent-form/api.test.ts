import { describe, expect, it, vi } from 'vitest';
import { parentFailureOf, takeToken } from './api.ts';

const TOKEN = 'e2eTokenAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAA';
const OTHER = 'e2eTokenBBBBBBBBBBBBBBBBBBBBBBBBBBBBBBBBBBB';

function fakeBrowser(hash: string, stored: string | null = null) {
  const replaced: string[] = [];
  const store = new Map<string, string>(stored ? [['zdravka:parent-link', stored]] : []);
  return {
    replaced,
    store,
    location: { hash, pathname: '/f', search: '' },
    history: {
      state: { step: 2 },
      replaceState: (_state: unknown, _unused: string, url?: string | URL | null) => {
        replaced.push(String(url));
      },
    },
    storage: {
      getItem: (k: string) => store.get(k) ?? null,
      setItem: (k: string, v: string) => store.set(k, v),
    },
  };
}

describe('parent link token (L-8)', () => {
  it('drops the token from the address bar and keeps it for a reload', () => {
    const browser = fakeBrowser(`#t=${TOKEN}`);
    expect(takeToken(browser.location, browser.history, browser.storage)).toBe(TOKEN);
    expect(browser.replaced).toEqual(['/f']);
    expect(browser.store.get('zdravka:parent-link')).toBe(TOKEN);

    const reloaded = fakeBrowser('', TOKEN);
    expect(takeToken(reloaded.location, reloaded.history, reloaded.storage)).toBe(TOKEN);
    expect(reloaded.replaced).toEqual([]);
  });

  it('lets a new link win and never falls back from a broken one', () => {
    const fresh = fakeBrowser(`#t=${OTHER}`, TOKEN);
    expect(takeToken(fresh.location, fresh.history, fresh.storage)).toBe(OTHER);
    const broken = fakeBrowser('#t=short', TOKEN);
    expect(takeToken(broken.location, broken.history, broken.storage)).toBeNull();
    expect(broken.replaced).toEqual(['/f']);
  });

  it('works in memory when storage is switched off', () => {
    const browser = fakeBrowser(`#t=${TOKEN}`);
    const throwing = {
      getItem: () => {
        throw new Error('denied');
      },
      setItem: () => {
        throw new Error('denied');
      },
    };
    expect(takeToken(browser.location, browser.history, throwing)).toBe(TOKEN);
  });
});

describe('parent API answers (mi-W17, M-1)', () => {
  it('classifies by status before code', () => {
    expect(parentFailureOf(401, null)).toBe('invalid_link');
    expect(parentFailureOf(410, 'something_new')).toBe('gone');
    expect(parentFailureOf(503, null)).toBe('server');
    expect(parentFailureOf(409, 'too_many_documents')).toBe('too_many_documents');
    expect(parentFailureOf(403, 'too_early')).toBe('too_early');
    expect(parentFailureOf(400, null)).toBe('rejected');
  });
});

describe('upload against the Worker (MJ-1)', () => {
  it('accepts the answer PUT /files/{id} really gives', async () => {
    const { uploadDocument } = await import('./api.ts');
    const id = '0193a000-0000-7000-8000-0000000000d1';
    const calls: string[] = [];
    vi.stubGlobal('fetch', (url: string) => {
      calls.push(url);
      const body = url.endsWith('/parent/documents')
        ? { documentId: id, uploadPath: `/api/v1/files/${id}` }
        : { documentId: id, status: 'stored' };
      return Promise.resolve(
        new Response(JSON.stringify(body), { status: url.endsWith('/parent/documents') ? 201 : 200 }),
      );
    });
    const blob = new Blob(['%PDF-1.4 fictional'], { type: 'application/pdf' });
    await expect(uploadDocument(TOKEN, { id, kind: 'health_certificate', blob })).resolves.toBe(id);
    expect(calls).toEqual(['/api/v1/parent/documents', `/api/v1/files/${id}`]);
    vi.unstubAllGlobals();
  });
});
