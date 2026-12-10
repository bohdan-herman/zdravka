/**
 * Autosave of the parent form (B1, M5.2): the draft lives in this browser's
 * `localStorage` for 24 hours and is cleared on submit. The key is derived
 * from the link's hash, never the token itself.
 */
export const DRAFT_TTL_MS = 24 * 60 * 60 * 1000;

type Stored<T> = { savedAt: number; step: number; value: T };

export type DraftStore = Pick<Storage, 'getItem' | 'setItem' | 'removeItem'>;

export function saveDraft<T>(store: DraftStore, key: string, step: number, value: T, now = Date.now()): void {
  try {
    store.setItem(key, JSON.stringify({ savedAt: now, step, value } satisfies Stored<T>));
  } catch {
    // Private mode or a full store: the form still works, only without autosave.
  }
}

/** The draft if it is younger than 24 h; an expired or broken draft is removed. */
export function loadDraft<T>(
  store: DraftStore,
  key: string,
  isValue: (value: unknown) => value is T,
  now = Date.now(),
): { step: number; value: T; savedAt: number } | null {
  const raw = store.getItem(key);
  if (raw === null) return null;
  try {
    const parsed = JSON.parse(raw) as Partial<Stored<unknown>>;
    if (
      typeof parsed.savedAt === 'number' &&
      now - parsed.savedAt < DRAFT_TTL_MS &&
      typeof parsed.step === 'number' &&
      isValue(parsed.value)
    ) {
      return { step: parsed.step, value: parsed.value, savedAt: parsed.savedAt };
    }
  } catch {
    // Fall through: a broken draft is dropped.
  }
  store.removeItem(key);
  return null;
}

export function clearDraft(store: DraftStore, key: string): void {
  store.removeItem(key);
}

/** A storage key that identifies the link without storing its token. */
export async function draftKey(kind: 'questionnaire' | 'declaration', token: string): Promise<string> {
  const digest = new Uint8Array(await crypto.subtle.digest('SHA-256', new TextEncoder().encode(token)));
  return `zdravka:${kind}:${[...digest.slice(0, 8)].map((b) => b.toString(16).padStart(2, '0')).join('')}`;
}
