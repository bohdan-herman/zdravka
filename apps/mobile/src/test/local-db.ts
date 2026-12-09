import { jest } from '@jest/globals';
import { drizzle } from 'drizzle-orm/expo-sqlite';
import { migrate } from 'drizzle-orm/expo-sqlite/migrator';
import type { SQLiteDatabase } from 'expo-sqlite';
import migrations from '../local-db/migrations/migrations';
import type { LocalDb } from '../local-db/open-database';
import * as schema from '../local-db/schema';

/**
 * A real device database for Jest: the app's Drizzle schema and migrations
 * over Node's built-in SQLite (`node:sqlite`), behind the slice of the
 * expo-sqlite synchronous API that drizzle-orm/expo-sqlite calls. Queries the
 * screens build run unchanged against seeded rows.
 */

type SqlValue = null | number | bigint | string | Uint8Array;
type NodeStatement = {
  run(...params: SqlValue[]): { changes: number | bigint; lastInsertRowid: number | bigint };
  all(...params: SqlValue[]): unknown[];
  get(...params: SqlValue[]): unknown;
  columns(): unknown[];
  setReturnArrays(enabled: boolean): void;
};
type NodeDatabase = { prepare(sql: string): NodeStatement; exec(sql: string): void; close(): void };
type NodeSqlite = { DatabaseSync: new (path: string) => NodeDatabase };

function bindable(params: unknown): SqlValue[] {
  const list = Array.isArray(params) ? (params as unknown[]) : [];
  return list.map((value) => {
    if (value === undefined) return null;
    if (typeof value === 'boolean') return value ? 1 : 0;
    return value as SqlValue;
  });
}

function fakeStatement(sqlite: NodeDatabase, sql: string) {
  const statement = sqlite.prepare(sql);
  const returnsRows = statement.columns().length > 0;
  return {
    executeSync(params: unknown) {
      const values = bindable(params);
      if (!returnsRows) {
        const { changes, lastInsertRowid } = statement.run(...values);
        return {
          changes: Number(changes),
          lastInsertRowId: Number(lastInsertRowid),
          getAllSync: () => [],
          getFirstSync: () => null,
        };
      }
      return {
        changes: 0,
        lastInsertRowId: 0,
        getAllSync: () => {
          statement.setReturnArrays(false);
          return statement.all(...values);
        },
        getFirstSync: () => {
          statement.setReturnArrays(false);
          return statement.get(...values) ?? null;
        },
      };
    },
    executeForRawResultSync(params: unknown) {
      const values = bindable(params);
      return {
        getAllSync: () => {
          statement.setReturnArrays(true);
          return statement.all(...values);
        },
      };
    },
    finalizeSync() {},
  };
}

export type TestDatabase = { db: LocalDb; close: () => void };

/** A fresh in-memory device database with every app migration applied. */
export async function openTestDatabase(): Promise<TestDatabase> {
  const { DatabaseSync } = jest.requireActual<NodeSqlite>('node:sqlite');
  const sqlite = new DatabaseSync(':memory:');
  const client = {
    prepareSync: (sql: string) => fakeStatement(sqlite, sql),
    execSync: (sql: string) => sqlite.exec(sql),
  } as unknown as SQLiteDatabase;
  const db = drizzle(client, { schema });
  await migrate(db, migrations);
  return { db, close: () => sqlite.close() };
}

let counter = 0;
/** Distinct, time-ordered UUID-shaped ids for seeded rows (UUIDv7 layout, deterministic). */
export function testId(): string {
  counter += 1;
  const hex = counter.toString(16).padStart(12, '0');
  return `01900000-0000-7000-8000-${hex}`;
}

export type SeedCamp = typeof schema.camps.$inferInsert;

/** A camp on this device; this device's user is a member named *Tereza*. */
export function seedCamp(db: LocalDb, overrides: Partial<SeedCamp> = {}): typeof schema.camps.$inferSelect {
  const camp: SeedCamp = {
    id: testId(),
    name: 'Bobří řeka 2026',
    startsOn: '2026-07-12',
    endsOn: '2026-07-25',
    timezone: 'Europe/Prague',
    isDemo: false,
    demoExpiresAt: null,
    closedAt: null,
    reportsPublishedAt: null,
    version: 1,
    role: 'medic',
    cursor: 0,
    epoch: 0,
    lastSyncAt: '2026-07-15T05:00:00.000Z',
    userId: '01900000-0000-7000-8000-ffffffffffff',
    ...overrides,
  };
  db.insert(schema.camps).values(camp).run();
  db.insert(schema.members)
    .values({
      id: testId(),
      campId: camp.id,
      userId: camp.userId ?? '01900000-0000-7000-8000-ffffffffffff',
      displayName: 'Tereza',
      role: camp.role,
      joinedAt: '2026-07-01T08:00:00.000Z',
      revokedAt: null,
    })
    .run();
  const row = db
    .select()
    .from(schema.camps)
    .all()
    .find((c) => c.id === camp.id);
  if (!row) throw new Error('seeded camp missing');
  return row;
}

export type SeedChild = typeof schema.children.$inferInsert;

/** A synced child row (as a pull would write it). */
export function seedChild(
  db: LocalDb,
  campId: string,
  overrides: Partial<SeedChild> = {},
): SeedChild & { id: string } {
  const child: SeedChild & { id: string } = {
    id: testId(),
    campId,
    firstName: 'Tomáš',
    lastName: 'Novák',
    birthDate: '2016-05-03',
    groupName: 'Vydry',
    guardianName: 'Petra Nováková',
    guardianPhone: '+420 777 123 456',
    insurerCode: '111',
    allergies: '',
    chronicConditions: '',
    notes: '',
    departedAt: null,
    version: 1,
    ...overrides,
  };
  db.insert(schema.children).values(child).run();
  return child;
}

export type SeedPlan = typeof schema.medicationPlans.$inferInsert;

export function seedPlan(
  db: LocalDb,
  campId: string,
  childId: string,
  overrides: Partial<Omit<SeedPlan, 'scheduleTimes'>> & { scheduleTimes?: string[] } = {},
): SeedPlan & { id: string } {
  const { scheduleTimes = ['07:30'], ...rest } = overrides;
  const plan: SeedPlan & { id: string } = {
    id: testId(),
    campId,
    childId,
    drugName: 'Zyrtec',
    doseText: '10 mg',
    route: 'oral',
    asNeeded: false,
    startsOn: '2026-07-12',
    endsOn: null,
    instructions: null,
    discontinuedAt: null,
    version: 1,
    ...rest,
    scheduleTimes: JSON.stringify(scheduleTimes),
  };
  db.insert(schema.medicationPlans).values(plan).run();
  return plan;
}

export type SeedDose = typeof schema.doseEvents.$inferInsert;

/** A dose event as another device (or this one) recorded it. */
export function seedDose(
  db: LocalDb,
  plan: { id: string; campId: string; childId: string },
  overrides: Partial<SeedDose> = {},
): SeedDose & { id: string } {
  const dose: SeedDose & { id: string } = {
    id: testId(),
    campId: plan.campId,
    childId: plan.childId,
    planId: plan.id,
    slotAt: '2026-07-15T05:30:00.000Z',
    status: 'given',
    note: null,
    recordedAt: '2026-07-15T05:32:00.000Z',
    recordedById: null,
    recordedByName: 'Jana',
    deviceId: 'device-b',
    receivedAt: '2026-07-15T05:33:00.000Z',
    ...overrides,
  };
  db.insert(schema.doseEvents).values(dose).run();
  return dose;
}

export type SeedEntry = typeof schema.diaryEntries.$inferInsert;

export function seedEntry(
  db: LocalDb,
  campId: string,
  childId: string,
  overrides: Partial<SeedEntry> = {},
): SeedEntry & { id: string } {
  const entry: SeedEntry & { id: string } = {
    id: testId(),
    campId,
    childId,
    kind: 'injury',
    occurredAt: '2026-07-15T12:20:00.000Z',
    summary: 'Odřené koleno',
    details: null,
    bodyView: null,
    bodyX: null,
    bodyY: null,
    bodyRegion: null,
    data: '{}',
    supersedesId: null,
    followUpOfId: null,
    resolvesDoseEventId: null,
    parentVisible: true,
    recordedAt: '2026-07-15T12:21:00.000Z',
    recordedById: null,
    recordedByName: 'Jana',
    deviceId: 'device-b',
    receivedAt: '2026-07-15T12:22:00.000Z',
    ...overrides,
  };
  db.insert(schema.diaryEntries).values(entry).run();
  return entry;
}

/** The item at `index`, or a test failure (instead of a non-null assertion). */
export function nth<T>(list: readonly T[], index: number): T {
  const item = list[index];
  if (item === undefined) throw new Error(`no item at ${index}`);
  return item;
}
