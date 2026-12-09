import { describe, expect, it } from 'vitest';
import { DRAFT_TTL_MS, clearDraft, draftKey, loadDraft, saveDraft } from './draft.ts';

class MemoryStore {
  items = new Map<string, string>();
  getItem(key: string) {
    return this.items.get(key) ?? null;
  }
  setItem(key: string, value: string) {
    this.items.set(key, value);
  }
  removeItem(key: string) {
    this.items.delete(key);
  }
}

const isName = (value: unknown): value is { name: string } =>
  typeof value === 'object' && value !== null && typeof (value as { name?: unknown }).name === 'string';

describe('parent form autosave (M5.2)', () => {
  it('restores a draft for 24 hours, then forgets it', () => {
    const store = new MemoryStore();
    saveDraft(store, 'k', 3, { name: 'Petra' }, 1_000);
    expect(loadDraft(store, 'k', isName, 1_000 + DRAFT_TTL_MS - 1)).toEqual({
      step: 3,
      value: { name: 'Petra' },
      savedAt: 1_000,
    });
    expect(loadDraft(store, 'k', isName, 1_000 + DRAFT_TTL_MS)).toBeNull();
    expect(store.items.size).toBe(0);
  });

  it('drops broken drafts and clears on submit', () => {
    const store = new MemoryStore();
    store.setItem('k', '{not json');
    expect(loadDraft(store, 'k', isName)).toBeNull();
    saveDraft(store, 'k', 1, { name: 'x' });
    clearDraft(store, 'k');
    expect(store.getItem('k')).toBeNull();
  });

  it('keys drafts by a hash of the link, never the token', async () => {
    const token = 'A'.repeat(43);
    const key = await draftKey('questionnaire', token);
    expect(key).toMatch(/^zdravka:questionnaire:[0-9a-f]{16}$/);
    expect(key).not.toContain(token);
  });
});
