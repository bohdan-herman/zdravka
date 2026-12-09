import { describe, expect, it } from 'vitest';
import type { AppPrismaClient } from '../db/client.ts';
import { campPrefix, deletePrefix, runRetention } from './purge.ts';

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

describe('retention job (M6.5, L-3)', () => {
  it('deletes files that arrived while the rows were being purged', async () => {
    const campId = '0190f5a4-0000-7000-8000-000000000001';
    const bucket = fakeBucket([`${campPrefix(campId)}children/a/1`]);
    const calls: string[] = [];
    const prisma = {
      $queryRaw: (strings: TemplateStringsArray) => {
        const sql = strings.join('?');
        calls.push(sql);
        if (sql.includes('camps_due_for_purge')) return Promise.resolve([{ id: campId }]);
        // An upload commits between the first prefix delete and the row purge.
        if (sql.includes('purge_camp')) bucket.stored.add(`${campPrefix(campId)}children/a/2`);
        return Promise.resolve([{ result: null }]);
      },
    } as unknown as Pick<AppPrismaClient, '$queryRaw'>;

    const report = await runRetention(prisma, bucket as unknown as Pick<R2Bucket, 'list' | 'delete'>);
    expect(report).toMatchObject({ purged: 1, failed: 0 });
    expect([...bucket.stored]).toEqual([]);
    expect(calls.some((sql) => sql.includes('housekeeping'))).toBe(true);
  });
});
