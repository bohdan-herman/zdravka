import { jest } from '@jest/globals';
import type * as ExpoSqliteModule from 'drizzle-orm/expo-sqlite';

type ExpoSqliteDrizzle = typeof ExpoSqliteModule;

/**
 * drizzle-orm/expo-sqlite with `useLiveQuery` answered synchronously from the
 * query itself, so a hook's own Drizzle query runs against the test database
 * (src/test/local-db.ts) on every render. Use as
 * `jest.mock('drizzle-orm/expo-sqlite', () => jest.requireActual<…>('…/test/live-query').liveQueryModule())`.
 */
export function liveQueryModule(): ExpoSqliteDrizzle {
  const actual = jest.requireActual<ExpoSqliteDrizzle>('drizzle-orm/expo-sqlite');
  return {
    ...actual,
    useLiveQuery: ((query: { all: () => unknown }) => ({
      data: query.all(),
      error: undefined,
      updatedAt: new Date(),
    })) as unknown as ExpoSqliteDrizzle['useLiveQuery'],
  };
}

/** expo-crypto's random bytes from the Node CSPRNG (ids of rows the app writes in tests). */
export function cryptoModule() {
  return {
    ...jest.requireActual<object>('expo-crypto'),
    getRandomBytes: (length: number) => globalThis.crypto.getRandomValues(new Uint8Array(length)),
  };
}
