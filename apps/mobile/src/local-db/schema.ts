import { sqliteTable, text } from 'drizzle-orm/sqlite-core';

/**
 * Local-only tables of the device database (ADR-0008). M0 creates the first
 * one so the migration path runs in both storage modes; synced entities and
 * the outbox follow in M2.
 */
export const settings = sqliteTable('settings', {
  key: text('key').primaryKey(),
  value: text('value').notNull(),
});
