import { integer, sqliteTable, text } from 'drizzle-orm/sqlite-core';

/**
 * The device database (ADR-0008, ADR-0012). The UI reads only from here.
 * Server rows keep the server's column meaning; dates are ISO strings.
 */

/** Device-local key/value settings (current camp, reminder preferences …). */
export const settings = sqliteTable('settings', {
  key: text('key').primaryKey(),
  value: text('value').notNull(),
});

/** Camps this device is a member of, with the caller's role and sync cursor. */
export const camps = sqliteTable('camps', {
  id: text('id').primaryKey(),
  name: text('name').notNull(),
  startsOn: text('starts_on').notNull(),
  endsOn: text('ends_on').notNull(),
  timezone: text('timezone').notNull(),
  isDemo: integer('is_demo', { mode: 'boolean' }).notNull(),
  demoExpiresAt: text('demo_expires_at'),
  closedAt: text('closed_at'),
  reportsPublishedAt: text('reports_published_at'),
  version: integer('version').notNull(),
  role: text('role', { enum: ['medic', 'leader'] }).notNull(),
  /** Last applied `sync_changes.seq` (M2). */
  cursor: integer('cursor').notNull().default(0),
});
