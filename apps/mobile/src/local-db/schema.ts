import { customType, index, integer, real, sqliteTable, text } from 'drizzle-orm/sqlite-core';

/**
 * The device database (ADR-0008, ADR-0012). The UI reads only from here.
 * Synced tables mirror the contract DTOs (camelCase in TypeScript, snake_case
 * columns); dates and instants are ISO strings, lists and JSON are text.
 */

/** Device-local key/value settings (current camp, device id, reminder preferences …). */
export const settings = sqliteTable('settings', {
  key: text('key').primaryKey(),
  value: text('value').notNull(),
});

/** Camps this device is a member of, with the caller's role and sync position. */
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
  /** Last applied `sync_changes.seq`. */
  cursor: integer('cursor').notNull().default(0),
  /** Membership epoch the cursor belongs to (ADR-0008 § Membership changes). */
  epoch: integer('epoch').notNull().default(0),
  /** Instant of the last complete pull. */
  lastSyncAt: text('last_sync_at'),
  /** This device's user in the camp (from the pull), for the name on its own records. */
  userId: text('user_id'),
});

export const members = sqliteTable(
  'members',
  {
    id: text('id').primaryKey(),
    campId: text('camp_id').notNull(),
    userId: text('user_id').notNull(),
    displayName: text('display_name').notNull(),
    role: text('role', { enum: ['medic', 'leader'] }).notNull(),
    joinedAt: text('joined_at').notNull(),
    revokedAt: text('revoked_at'),
  },
  (t) => [index('members_camp').on(t.campId)],
);

export const children = sqliteTable(
  'children',
  {
    id: text('id').primaryKey(),
    campId: text('camp_id').notNull(),
    firstName: text('first_name').notNull(),
    lastName: text('last_name').notNull(),
    birthDate: text('birth_date').notNull(),
    groupName: text('group_name'),
    guardianName: text('guardian_name'),
    guardianPhone: text('guardian_phone'),
    insurerCode: text('insurer_code'),
    allergies: text('allergies').notNull(),
    chronicConditions: text('chronic_conditions').notNull(),
    notes: text('notes').notNull(),
    departedAt: text('departed_at'),
    /** The server's version, or the predicted one while an edit is pending. */
    version: integer('version').notNull(),
  },
  (t) => [index('children_camp').on(t.campId, t.lastName, t.firstName)],
);

export const medicationPlans = sqliteTable(
  'medication_plans',
  {
    id: text('id').primaryKey(),
    campId: text('camp_id').notNull(),
    childId: text('child_id').notNull(),
    drugName: text('drug_name').notNull(),
    doseText: text('dose_text').notNull(),
    route: text('route').notNull(),
    /** JSON array of `HH:MM`. */
    scheduleTimes: text('schedule_times').notNull(),
    asNeeded: integer('as_needed', { mode: 'boolean' }).notNull(),
    startsOn: text('starts_on').notNull(),
    endsOn: text('ends_on'),
    instructions: text('instructions'),
    discontinuedAt: text('discontinued_at'),
    version: integer('version').notNull(),
  },
  (t) => [index('plans_child').on(t.campId, t.childId)],
);

export const doseEvents = sqliteTable(
  'dose_events',
  {
    id: text('id').primaryKey(),
    campId: text('camp_id').notNull(),
    childId: text('child_id').notNull(),
    planId: text('plan_id').notNull(),
    slotAt: text('slot_at'),
    status: text('status', { enum: ['given', 'refused', 'absent', 'skipped', 'undone'] }).notNull(),
    note: text('note'),
    recordedAt: text('recorded_at').notNull(),
    recordedById: text('recorded_by_id'),
    recordedByName: text('recorded_by_name').notNull(),
    deviceId: text('device_id').notNull(),
    /** Null until the server has it. */
    receivedAt: text('received_at'),
  },
  (t) => [index('doses_plan_slot').on(t.planId, t.slotAt), index('doses_child').on(t.campId, t.childId)],
);

export const diaryEntries = sqliteTable(
  'diary_entries',
  {
    id: text('id').primaryKey(),
    campId: text('camp_id').notNull(),
    childId: text('child_id').notNull(),
    kind: text('kind').notNull(),
    occurredAt: text('occurred_at').notNull(),
    summary: text('summary').notNull(),
    details: text('details'),
    bodyView: text('body_view', { enum: ['front', 'back'] }),
    bodyX: real('body_x'),
    bodyY: real('body_y'),
    bodyRegion: text('body_region'),
    /** Kind-specific JSON object. */
    data: text('data').notNull(),
    supersedesId: text('supersedes_id'),
    followUpOfId: text('follow_up_of_id'),
    resolvesDoseEventId: text('resolves_dose_event_id'),
    parentVisible: integer('parent_visible', { mode: 'boolean' }).notNull(),
    recordedAt: text('recorded_at').notNull(),
    recordedById: text('recorded_by_id'),
    recordedByName: text('recorded_by_name').notNull(),
    deviceId: text('device_id').notNull(),
    receivedAt: text('received_at'),
  },
  (t) => [
    index('diary_child').on(t.campId, t.childId, t.occurredAt),
    index('diary_kind').on(t.campId, t.kind),
  ],
);

/** Parent links of the camp's children (medic devices only); the token itself never reaches a device. */
export const parentLinks = sqliteTable(
  'parent_links',
  {
    id: text('id').primaryKey(),
    campId: text('camp_id').notNull(),
    childId: text('child_id').notNull(),
    expiresAt: text('expires_at').notNull(),
    lastUsedAt: text('last_used_at'),
    revokedAt: text('revoked_at'),
    reportLockedAt: text('report_locked_at'),
    createdAt: text('created_at').notNull(),
  },
  (t) => [index('parent_links_child').on(t.campId, t.childId)],
);

/** *Došlé*: what parents sent (medic devices only). The payload stays JSON, parsed per kind on display. */
export const parentSubmissions = sqliteTable(
  'parent_submissions',
  {
    id: text('id').primaryKey(),
    campId: text('camp_id').notNull(),
    childId: text('child_id').notNull(),
    parentLinkId: text('parent_link_id').notNull(),
    kind: text('kind', { enum: ['questionnaire', 'declaration', 'update'] }).notNull(),
    schemaVersion: integer('schema_version').notNull(),
    payload: text('payload').notNull(),
    declarationDate: text('declaration_date'),
    submittedAt: text('submitted_at').notNull(),
  },
  (t) => [
    index('submissions_camp').on(t.campId, t.submittedAt),
    index('submissions_child').on(t.campId, t.childId, t.kind),
  ],
);

/** Append-only reviews of inbox items; the latest per submission decides its state. */
export const submissionReviews = sqliteTable(
  'submission_reviews',
  {
    id: text('id').primaryKey(),
    campId: text('camp_id').notNull(),
    submissionId: text('submission_id').notNull(),
    outcome: text('outcome', { enum: ['accepted', 'dismissed', 'flagged'] }).notNull(),
    note: text('note'),
    reviewedById: text('reviewed_by_id'),
    reviewedByName: text('reviewed_by_name').notNull(),
    deviceId: text('device_id').notNull(),
    recordedAt: text('recorded_at').notNull(),
    receivedAt: text('received_at'),
  },
  (t) => [index('reviews_submission').on(t.submissionId, t.recordedAt)],
);

/** Raw bytes in a BLOB column (expo-sqlite binds and returns `Uint8Array`). */
const bytes = customType<{ data: Uint8Array; driverData: Uint8Array }>({ dataType: () => 'blob' });

/**
 * Document metadata (medic devices only): from sync, or written here first
 * for a photo taken on this device (`pending_upload` until the server has it).
 */
export const childDocuments = sqliteTable(
  'child_documents',
  {
    id: text('id').primaryKey(),
    campId: text('camp_id').notNull(),
    childId: text('child_id').notNull(),
    kind: text('kind').notNull(),
    // `over_limit`: refused because the camp's document limit is reached (local only).
    status: text('status', { enum: ['pending_upload', 'stored', 'rejected', 'over_limit'] }).notNull(),
    contentType: text('content_type').notNull(),
    byteSize: integer('byte_size').notNull(),
    sha256: text('sha256').notNull(),
    fromParent: integer('from_parent', { mode: 'boolean' }).notNull(),
    sourceSubmissionId: text('source_submission_id'),
    storedAt: text('stored_at'),
    deletedAt: text('deleted_at'),
    createdAt: text('created_at').notNull(),
    version: integer('version').notNull(),
  },
  (t) => [index('documents_child').on(t.campId, t.childId)],
);

/**
 * Document bytes inside the encrypted database (ADR-0012 § 6), never plain
 * files: photos taken here until uploaded, and prefetched copies (M6.3).
 */
export const documentBlobs = sqliteTable(
  'document_blobs',
  {
    id: text('id').primaryKey(),
    campId: text('camp_id').notNull(),
    bytes: bytes('bytes').notNull(),
    byteSize: integer('byte_size').notNull(),
    savedAt: text('saved_at').notNull(),
  },
  (t) => [index('blobs_camp').on(t.campId)],
);

/** Local writes waiting for the server, in creation order (ADR-0008). */
export const outbox = sqliteTable(
  'outbox',
  {
    /** Insertion order: the order the server must see (a child before its plan). */
    seq: integer('seq').primaryKey({ autoIncrement: true }),
    mutationId: text('mutation_id').notNull().unique(),
    campId: text('camp_id').notNull(),
    /** The row the mutation writes, for the rebase rule without parsing the payload. */
    rowEntity: text('row_entity').notNull(),
    rowId: text('row_id').notNull(),
    /** The contract `Mutation` as JSON. */
    payload: text('payload').notNull(),
    createdAt: text('created_at').notNull(),
  },
  (t) => [index('outbox_camp').on(t.campId, t.seq), index('outbox_row').on(t.rowEntity, t.rowId)],
);

/** Conflicts and rejections, kept for the medic (*Problémy se synchronizací*), never dropped silently. */
export const syncProblems = sqliteTable(
  'sync_problems',
  {
    mutationId: text('mutation_id').primaryKey(),
    campId: text('camp_id').notNull(),
    status: text('status', { enum: ['conflict', 'rejected'] }).notNull(),
    code: text('code'),
    payload: text('payload').notNull(),
    createdAt: text('created_at').notNull(),
  },
  (t) => [index('problems_camp').on(t.campId)],
);
