import { describe, expect, it } from 'vitest';
import { campPrefix, deletePrefix } from './purge.ts';

function fakeBucket(keys: string[]) {
  const stored = new Set(keys);
  return {
    stored,
    list: ({ prefix, limit, cursor }: { prefix: string; limit: number; cursor?: string }) => {
      const all = [...stored].filter((key) => key.startsWith(prefix)).sort();
      const start = cursor ? Number(cursor) : 0;
      const slice = all.slice(start, start + limit);
      const truncated = start + limit < all.length;
      return Promise.resolve({
        objects: slice.map((key) => ({ key })),
        truncated,
        cursor: truncated ? String(start + limit) : undefined,
      });
    },
    delete: (toDelete: string[]) => {
      for (const key of toDelete) stored.delete(key);
      return Promise.resolve();
    },
  };
}

describe('retention R2 prefix delete (M6.5)', () => {
  it('deletes only the camp prefix and is idempotent', async () => {
    const keys = Array.from(
      { length: 2500 },
      (_, i) => `${campPrefix('a')}children/c/${String(i).padStart(4, '0')}`,
    );
    const bucket = fakeBucket([...keys, 'camps/b/children/c/1']);
    const asR2 = bucket as unknown as Pick<R2Bucket, 'list' | 'delete'>;
    expect(await deletePrefix(asR2, campPrefix('a'))).toBe(2500);
    expect([...bucket.stored]).toEqual(['camps/b/children/c/1']);
    expect(await deletePrefix(asR2, campPrefix('a'))).toBe(0);
  });
});
