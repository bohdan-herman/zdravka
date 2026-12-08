import { beforeEach, describe, expect, it, jest } from '@jest/globals';
import { migrate } from 'drizzle-orm/expo-sqlite/migrator';
import { isRunningInExpoGo } from 'expo';
import { getOrCreateDatabaseKey } from './database-key';
import { openLocalDatabase } from './open-database';

const mockKey = 'ab'.repeat(32);
const mockStatements: string[] = [];
let mockCipherVersion: string | null = null;

const mockSqlite = {
  getFirstAsync: jest.fn(async (sql: string) => {
    mockStatements.push(sql);
    return sql === 'PRAGMA cipher_version'
      ? mockCipherVersion
        ? { cipher_version: mockCipherVersion }
        : null
      : { n: 0 };
  }),
  execAsync: jest.fn(async (sql: string) => {
    mockStatements.push(sql);
  }),
  closeAsync: jest.fn(async () => undefined),
};

jest.mock('expo-sqlite', () => ({ openDatabaseAsync: jest.fn(async () => mockSqlite) }));
jest.mock('expo', () => ({ isRunningInExpoGo: jest.fn() }));
jest.mock('./database-key', () => ({ getOrCreateDatabaseKey: jest.fn(async () => mockKey) }));
jest.mock('drizzle-orm/expo-sqlite', () => ({ drizzle: jest.fn(() => ({ kind: 'drizzle' })) }));
jest.mock('drizzle-orm/expo-sqlite/migrator', () => ({ migrate: jest.fn(async () => undefined) }));

function runningIn(expoGo: boolean, cipher: string | null) {
  jest.mocked(isRunningInExpoGo).mockReturnValue(expoGo);
  mockCipherVersion = cipher;
}

describe('openLocalDatabase', () => {
  beforeEach(() => {
    mockStatements.length = 0;
    jest.clearAllMocks();
  });

  it('keys an SQLCipher database before the first read, then migrates', async () => {
    runningIn(false, '4.6.1 community');

    const result = await openLocalDatabase();

    expect(result).toMatchObject({
      status: 'ready',
      database: { mode: 'encrypted', cipherVersion: '4.6.1 community' },
    });
    expect(mockStatements).toEqual([
      'PRAGMA cipher_version',
      `PRAGMA key = "x'${mockKey}'"`,
      'SELECT count(*) FROM sqlite_master',
    ]);
    expect(migrate).toHaveBeenCalledTimes(1);
  });

  it('runs unencrypted in Expo Go without creating a key', async () => {
    runningIn(true, null);

    const result = await openLocalDatabase();

    expect(result).toMatchObject({
      status: 'ready',
      database: { mode: 'demo-unencrypted', cipherVersion: null },
    });
    expect(mockStatements).toEqual(['PRAGMA cipher_version']);
    expect(getOrCreateDatabaseKey).not.toHaveBeenCalled();
    expect(migrate).toHaveBeenCalledTimes(1);
  });

  it('refuses a build without SQLCipher: closes the file and stores nothing', async () => {
    runningIn(false, null);

    expect(await openLocalDatabase()).toEqual({ status: 'blocked' });
    expect(mockSqlite.closeAsync).toHaveBeenCalled();
    expect(migrate).not.toHaveBeenCalled();
    expect(getOrCreateDatabaseKey).not.toHaveBeenCalled();
  });
});
