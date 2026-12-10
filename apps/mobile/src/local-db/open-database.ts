import { drizzle, type ExpoSQLiteDatabase } from 'drizzle-orm/expo-sqlite';
import { migrate } from 'drizzle-orm/expo-sqlite/migrator';
import { isRunningInExpoGo } from 'expo';
import { deleteDatabaseAsync, openDatabaseAsync, type SQLiteDatabase } from 'expo-sqlite';
import { deleteDatabaseKey, getOrCreateDatabaseKey } from './database-key';
import migrations from './migrations/migrations';
import * as schema from './schema';
import { decideStorageMode } from './storage-mode';

export const DATABASE_NAME = 'zdravka.db';

export type LocalDb = ExpoSQLiteDatabase<typeof schema>;

export type LocalDatabase = {
  mode: 'encrypted' | 'demo-unencrypted';
  cipherVersion: string | null;
  db: LocalDb;
  sqlite: SQLiteDatabase;
};

export type OpenDatabaseResult = { status: 'ready'; database: LocalDatabase } | { status: 'blocked' };

/** `PRAGMA cipher_version` answers only when SQLCipher is linked; it does not read the file. */
async function readCipherVersion(sqlite: SQLiteDatabase): Promise<string | null> {
  const row = await sqlite.getFirstAsync<{ cipher_version?: unknown }>('PRAGMA cipher_version');
  return typeof row?.cipher_version === 'string' && row.cipher_version.length > 0 ? row.cipher_version : null;
}

/**
 * Opens the device database in the mode the binary supports (ADR-0012).
 * Without SQLCipher `PRAGMA key` silently does nothing, so the mode is decided
 * from `PRAGMA cipher_version`, never assumed. In encrypted mode the key is
 * applied before the first read and checked by reading the schema (a wrong key
 * fails here, not later). Then the Drizzle migrations run.
 */
export async function openLocalDatabase(): Promise<OpenDatabaseResult> {
  // The change listener lets screens re-render on local writes (`useLiveQuery`).
  const sqlite = await openDatabaseAsync(DATABASE_NAME, { enableChangeListener: true });
  const cipherVersion = await readCipherVersion(sqlite);
  const mode = decideStorageMode({ cipherVersion, isExpoGo: isRunningInExpoGo() });

  if (mode === 'blocked') {
    await sqlite.closeAsync();
    return { status: 'blocked' };
  }
  if (mode === 'encrypted') {
    const key = await getOrCreateDatabaseKey(); // 64 hex characters, checked: safe to inline
    await sqlite.execAsync(`PRAGMA key = "x'${key}'"`);
    await sqlite.getFirstAsync('SELECT count(*) FROM sqlite_master');
  }

  const db = drizzle(sqlite, { schema });
  await migrate(db, migrations);
  return { status: 'ready', database: { mode, cipherVersion, db, sqlite } };
}

/**
 * Destroys everything health-related on the device (ADR-0012 § 8): the
 * database file and its key. The caller removes the session token.
 */
export async function destroyLocalDatabase(database: LocalDatabase): Promise<void> {
  await database.sqlite.closeAsync();
  await deleteDatabaseAsync(DATABASE_NAME);
  await deleteDatabaseKey();
}
