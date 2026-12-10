import { ChildDocumentRow } from './documents.ts';
import { z } from 'zod';
import { MemberRole } from './camps.ts';
import { ChildDto, ChildInput, PlanDto, PlanInput } from './children.ts';
import { Instant, IsoDate, TimeZone, Uuid } from './common.ts';
import { ReviewOutcome, SubmissionReviewInput } from './parents.ts';
import { BodyView, DiaryEntryInput, DiaryEntryKind, DoseEventInput, DoseStatus } from './records.ts';

/** Most mutations per push request (ADR-0008). */
export const MAX_PUSH_MUTATIONS = 100;
/** Most changes per pull page. */
export const MAX_PULL_LIMIT = 500;

// --- Device → server ----------------------------------------------------------

const Version = z.number().int().positive();

/**
 * One offline write. `mutationId` (UUIDv7) makes retries safe: the server
 * stores the result per id. Mutable rows carry the version the edit was based
 * on (null = new row); append-only records have no version.
 */
export const Mutation = z.discriminatedUnion('type', [
  z
    .object({
      type: z.literal('child.upsert'),
      mutationId: Uuid,
      baseVersion: Version.nullable(),
      child: ChildInput,
    })
    .strict(),
  z
    .object({
      type: z.literal('plan.upsert'),
      mutationId: Uuid,
      baseVersion: Version.nullable(),
      plan: PlanInput,
    })
    .strict(),
  z.object({ type: z.literal('dose.record'), mutationId: Uuid, dose: DoseEventInput }).strict(),
  z.object({ type: z.literal('diary.append'), mutationId: Uuid, entry: DiaryEntryInput }).strict(),
  z.object({ type: z.literal('review.append'), mutationId: Uuid, review: SubmissionReviewInput }).strict(),
]);
export type Mutation = z.infer<typeof Mutation>;
export type MutationType = Mutation['type'];

export const PushRequest = z
  .object({ campId: Uuid, deviceId: Uuid, mutations: z.array(Mutation).min(1).max(MAX_PUSH_MUTATIONS) })
  .strict();
export type PushRequest = z.infer<typeof PushRequest>;

export const RejectCode = z.enum(['forbidden', 'invalid', 'not_found', 'camp_closed', 'id_taken']);
export type RejectCode = z.infer<typeof RejectCode>;

/** The server's row when a versioned edit was stale: the device shows it and keeps the edit as a problem. */
export const ConflictCurrent = z.discriminatedUnion('entity', [
  z.object({ entity: z.literal('child'), data: ChildDto }).strict(),
  z.object({ entity: z.literal('medication_plan'), data: PlanDto }).strict(),
]);
export type ConflictCurrent = z.infer<typeof ConflictCurrent>;

export const MutationResult = z.discriminatedUnion('status', [
  z.object({ mutationId: Uuid, status: z.literal('applied'), version: Version.nullable() }).strict(),
  z.object({ mutationId: Uuid, status: z.literal('duplicate') }).strict(),
  z.object({ mutationId: Uuid, status: z.literal('conflict'), current: ConflictCurrent }).strict(),
  z.object({ mutationId: Uuid, status: z.literal('rejected'), code: RejectCode }).strict(),
]);
export type MutationResult = z.infer<typeof MutationResult>;

export const PushResponse = z.object({ results: z.array(MutationResult), serverTime: Instant }).strict();
export type PushResponse = z.infer<typeof PushResponse>;

// --- Server → device ----------------------------------------------------------

export const SyncEntity = z.enum([
  'camp',
  'camp_member',
  'child',
  'medication_plan',
  'dose_event',
  'diary_entry',
  'parent_link',
  'parent_submission',
  'submission_review',
  'child_document',
]);
export type SyncEntity = z.infer<typeof SyncEntity>;

export const CampRow = z
  .object({
    id: Uuid,
    name: z.string(),
    startsOn: IsoDate,
    endsOn: IsoDate,
    timezone: TimeZone,
    isDemo: z.boolean(),
    closedAt: Instant.nullable(),
    reportsPublishedAt: Instant.nullable(),
    version: Version,
  })
  .strict();
export type CampRow = z.infer<typeof CampRow>;

export const MemberRow = z
  .object({
    id: Uuid,
    campId: Uuid,
    userId: Uuid,
    displayName: z.string(),
    role: MemberRole,
    joinedAt: Instant,
    revokedAt: Instant.nullable(),
  })
  .strict();
export type MemberRow = z.infer<typeof MemberRow>;

const RecordedBy = {
  recordedById: Uuid.nullable(),
  recordedByName: z.string(),
  deviceId: Uuid,
  receivedAt: Instant,
};

export const DoseEventRow = z
  .object({
    id: Uuid,
    campId: Uuid,
    childId: Uuid,
    planId: Uuid,
    slotAt: Instant.nullable(),
    status: DoseStatus,
    note: z.string().nullable(),
    recordedAt: Instant,
    ...RecordedBy,
  })
  .strict();
export type DoseEventRow = z.infer<typeof DoseEventRow>;

/** Diary rows are flat; `data` is parsed per kind where it is used (`packages/domain`). */
export const DiaryEntryRow = z
  .object({
    id: Uuid,
    campId: Uuid,
    childId: Uuid,
    kind: DiaryEntryKind,
    occurredAt: Instant,
    summary: z.string(),
    details: z.string().nullable(),
    bodyView: BodyView.nullable(),
    bodyX: z.number().min(0).max(1).nullable(),
    bodyY: z.number().min(0).max(1).nullable(),
    bodyRegion: z.string().nullable(),
    data: z.record(z.string(), z.unknown()),
    supersedesId: Uuid.nullable(),
    followUpOfId: Uuid.nullable(),
    resolvesDoseEventId: Uuid.nullable(),
    parentVisible: z.boolean(),
    recordedAt: Instant,
    ...RecordedBy,
  })
  .strict();
export type DiaryEntryRow = z.infer<typeof DiaryEntryRow>;

/** Link status for the child card (medic devices only); the token never leaves the server. */
export const ParentLinkRow = z
  .object({
    id: Uuid,
    campId: Uuid,
    childId: Uuid,
    expiresAt: Instant,
    lastUsedAt: Instant.nullable(),
    revokedAt: Instant.nullable(),
    /** Set once five wrong birth dates locked the report for this link (H-2). */
    reportLockedAt: Instant.nullable(),
    createdAt: Instant,
  })
  .strict();
export type ParentLinkRow = z.infer<typeof ParentLinkRow>;

/** An inbox item (medic devices only). The payload is parsed per kind where it is shown. */
export const ParentSubmissionRow = z
  .object({
    id: Uuid,
    campId: Uuid,
    childId: Uuid,
    parentLinkId: Uuid,
    kind: z.enum(['questionnaire', 'declaration', 'update']),
    schemaVersion: z.number().int(),
    payload: z.record(z.string(), z.unknown()),
    declarationDate: IsoDate.nullable(),
    submittedAt: Instant,
  })
  .strict();
export type ParentSubmissionRow = z.infer<typeof ParentSubmissionRow>;

export const SubmissionReviewRow = z
  .object({
    id: Uuid,
    campId: Uuid,
    submissionId: Uuid,
    outcome: ReviewOutcome,
    note: z.string().nullable(),
    reviewedById: Uuid.nullable(),
    reviewedByName: z.string(),
    deviceId: Uuid,
    recordedAt: Instant,
    receivedAt: Instant,
  })
  .strict();
export type SubmissionReviewRow = z.infer<typeof SubmissionReviewRow>;

const Seq = z.number().int().positive();
const upsert = <E extends SyncEntity, S extends z.ZodType>(entity: E, data: S) =>
  z.object({ seq: Seq, entity: z.literal(entity), op: z.literal('upsert'), rowId: Uuid, data }).strict();

export const UpsertChange = z.discriminatedUnion('entity', [
  upsert('camp', CampRow),
  upsert('camp_member', MemberRow),
  upsert('child', ChildDto),
  upsert('medication_plan', PlanDto),
  upsert('dose_event', DoseEventRow),
  upsert('diary_entry', DiaryEntryRow),
  upsert('parent_link', ParentLinkRow),
  upsert('parent_submission', ParentSubmissionRow),
  upsert('submission_review', SubmissionReviewRow),
  upsert('child_document', ChildDocumentRow),
]);
export const DeleteChange = z
  .object({ seq: Seq, entity: SyncEntity, op: z.literal('delete'), rowId: Uuid })
  .strict();
export const Change = z.union([UpsertChange, DeleteChange]);
export type Change = z.infer<typeof Change>;
export type UpsertChange = z.infer<typeof UpsertChange>;

/**
 * `GET /api/v1/sync/pull`. `epoch` is the membership epoch the device last
 * saw; after a role change the server answers `409 resync` and the device
 * pulls again from 0 (ADR-0008).
 */
export const PullQuery = z
  .object({
    campId: Uuid,
    cursor: z.coerce.number().int().min(0),
    epoch: z.coerce.number().int().min(0),
    limit: z.coerce.number().int().min(1).max(MAX_PULL_LIMIT).default(MAX_PULL_LIMIT),
  })
  .strict();
export type PullQuery = z.input<typeof PullQuery>;

export const PullResponse = z
  .object({
    changes: z.array(Change),
    nextCursor: z.number().int().min(0),
    hasMore: z.boolean(),
    epoch: z.number().int().min(0),
    role: MemberRole,
    /** The caller, so the device knows which member it is offline (name on its own records). */
    userId: Uuid,
    serverTime: Instant,
  })
  .strict();
export type PullResponse = z.infer<typeof PullResponse>;
