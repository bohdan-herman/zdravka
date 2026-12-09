import {
  CampRow,
  ChildDto,
  DiaryEntryRow,
  DoseEventRow,
  MemberRow,
  ChildDocumentRow,
  ParentLinkRow,
  ParentSubmissionRow,
  PlanDto,
  SubmissionReviewRow,
  type Change,
  type SyncEntity,
} from '@zdravka/contracts';
import { z } from 'zod';

/**
 * `sync_changes.payload` is the row as `to_jsonb` wrote it (snake_case,
 * timestamps with microseconds). These parsers turn it into the contract DTO
 * and validate it on the way out, so a device never receives a column the
 * contract does not name.
 */
const instant = z.string().transform((value) => new Date(value).toISOString());
const nullableInstant = instant.nullable();

const campPayload = z
  .object({
    id: z.string(),
    name: z.string(),
    starts_on: z.string(),
    ends_on: z.string(),
    timezone: z.string(),
    is_demo: z.boolean(),
    closed_at: nullableInstant,
    reports_published_at: nullableInstant,
    version: z.number(),
  })
  .transform((r) =>
    CampRow.parse({
      id: r.id,
      name: r.name,
      startsOn: r.starts_on,
      endsOn: r.ends_on,
      timezone: r.timezone,
      isDemo: r.is_demo,
      closedAt: r.closed_at,
      reportsPublishedAt: r.reports_published_at,
      version: r.version,
    }),
  );

const memberPayload = z
  .object({
    id: z.string(),
    camp_id: z.string(),
    user_id: z.string(),
    display_name: z.string(),
    role: z.string(),
    joined_at: instant,
    revoked_at: nullableInstant,
  })
  .transform((r) =>
    MemberRow.parse({
      id: r.id,
      campId: r.camp_id,
      userId: r.user_id,
      displayName: r.display_name,
      role: r.role,
      joinedAt: r.joined_at,
      revokedAt: r.revoked_at,
    }),
  );

const childPayload = z
  .object({
    id: z.string(),
    camp_id: z.string(),
    first_name: z.string(),
    last_name: z.string(),
    birth_date: z.string(),
    group_name: z.string().nullable(),
    guardian_name: z.string().nullable(),
    guardian_phone: z.string().nullable(),
    insurer_code: z.string().nullable(),
    allergies: z.string(),
    chronic_conditions: z.string(),
    notes: z.string(),
    departed_at: nullableInstant,
    version: z.number(),
  })
  .transform((r) =>
    ChildDto.parse({
      id: r.id,
      campId: r.camp_id,
      firstName: r.first_name,
      lastName: r.last_name,
      birthDate: r.birth_date,
      groupName: r.group_name,
      guardianName: r.guardian_name,
      guardianPhone: r.guardian_phone,
      insurerCode: r.insurer_code,
      allergies: r.allergies,
      chronicConditions: r.chronic_conditions,
      notes: r.notes,
      departedAt: r.departed_at,
      version: r.version,
    }),
  );

const planPayload = z
  .object({
    id: z.string(),
    camp_id: z.string(),
    child_id: z.string(),
    drug_name: z.string(),
    dose_text: z.string(),
    route: z.string(),
    schedule_times: z.array(z.string()),
    as_needed: z.boolean(),
    starts_on: z.string(),
    ends_on: z.string().nullable(),
    instructions: z.string().nullable(),
    discontinued_at: nullableInstant,
    version: z.number(),
  })
  .transform((r) =>
    PlanDto.parse({
      id: r.id,
      campId: r.camp_id,
      childId: r.child_id,
      drugName: r.drug_name,
      doseText: r.dose_text,
      route: r.route,
      scheduleTimes: r.schedule_times,
      asNeeded: r.as_needed,
      startsOn: r.starts_on,
      endsOn: r.ends_on,
      instructions: r.instructions,
      discontinuedAt: r.discontinued_at,
      version: r.version,
    }),
  );

const recordedBy = {
  recorded_by_id: z.string().nullable(),
  recorded_by_name: z.string(),
  device_id: z.string(),
  recorded_at: instant,
  received_at: instant,
};

const dosePayload = z
  .object({
    id: z.string(),
    camp_id: z.string(),
    child_id: z.string(),
    plan_id: z.string(),
    slot_at: nullableInstant,
    status: z.string(),
    note: z.string().nullable(),
    ...recordedBy,
  })
  .transform((r) =>
    DoseEventRow.parse({
      id: r.id,
      campId: r.camp_id,
      childId: r.child_id,
      planId: r.plan_id,
      slotAt: r.slot_at,
      status: r.status,
      note: r.note,
      recordedAt: r.recorded_at,
      recordedById: r.recorded_by_id,
      recordedByName: r.recorded_by_name,
      deviceId: r.device_id,
      receivedAt: r.received_at,
    }),
  );

const diaryPayload = z
  .object({
    id: z.string(),
    camp_id: z.string(),
    child_id: z.string(),
    kind: z.string(),
    occurred_at: instant,
    summary: z.string(),
    details: z.string().nullable(),
    body_view: z.string().nullable(),
    body_x: z.number().nullable(),
    body_y: z.number().nullable(),
    body_region: z.string().nullable(),
    data: z.record(z.string(), z.unknown()),
    supersedes_id: z.string().nullable(),
    follow_up_of_id: z.string().nullable(),
    resolves_dose_event_id: z.string().nullable(),
    parent_visible: z.boolean(),
    ...recordedBy,
  })
  .transform((r) =>
    DiaryEntryRow.parse({
      id: r.id,
      campId: r.camp_id,
      childId: r.child_id,
      kind: r.kind,
      occurredAt: r.occurred_at,
      summary: r.summary,
      details: r.details,
      bodyView: r.body_view,
      bodyX: r.body_x,
      bodyY: r.body_y,
      bodyRegion: r.body_region,
      data: r.data,
      supersedesId: r.supersedes_id,
      followUpOfId: r.follow_up_of_id,
      resolvesDoseEventId: r.resolves_dose_event_id,
      parentVisible: r.parent_visible,
      recordedAt: r.recorded_at,
      recordedById: r.recorded_by_id,
      recordedByName: r.recorded_by_name,
      deviceId: r.device_id,
      receivedAt: r.received_at,
    }),
  );

/** `to_jsonb(bytea)` renders `\\x…` hex. */
const byteaHex = z
  .string()
  .regex(/^\\x[0-9a-f]{64}$/)
  .transform((value) => value.slice(2));

const documentPayload = z
  .object({
    id: z.string(),
    camp_id: z.string(),
    child_id: z.string(),
    kind: z.string(),
    status: z.string(),
    content_type: z.string(),
    byte_size: z.number(),
    sha256: byteaHex,
    uploaded_by_parent_link_id: z.string().nullable(),
    source_submission_id: z.string().nullable(),
    stored_at: nullableInstant,
    deleted_at: nullableInstant,
    created_at: instant,
    version: z.number(),
  })
  .transform((r) =>
    ChildDocumentRow.parse({
      id: r.id,
      campId: r.camp_id,
      childId: r.child_id,
      kind: r.kind,
      status: r.status,
      contentType: r.content_type,
      byteSize: r.byte_size,
      sha256: r.sha256,
      fromParent: r.uploaded_by_parent_link_id !== null,
      sourceSubmissionId: r.source_submission_id,
      storedAt: r.stored_at,
      deletedAt: r.deleted_at,
      createdAt: r.created_at,
      version: r.version,
    }),
  );

const parentLinkPayload = z
  .object({
    id: z.string(),
    camp_id: z.string(),
    child_id: z.string(),
    expires_at: instant,
    last_used_at: nullableInstant,
    revoked_at: nullableInstant,
    // Rows captured before the H-2 migration have no such key.
    report_locked_at: nullableInstant.optional(),
    created_at: instant,
  })
  .transform((r) =>
    ParentLinkRow.parse({
      id: r.id,
      campId: r.camp_id,
      childId: r.child_id,
      expiresAt: r.expires_at,
      lastUsedAt: r.last_used_at,
      revokedAt: r.revoked_at,
      reportLockedAt: r.report_locked_at ?? null,
      createdAt: r.created_at,
    }),
  );

const submissionPayload = z
  .object({
    id: z.string(),
    camp_id: z.string(),
    child_id: z.string(),
    parent_link_id: z.string(),
    kind: z.string(),
    schema_version: z.number(),
    payload: z.record(z.string(), z.unknown()),
    declaration_date: z.string().nullable(),
    submitted_at: instant,
  })
  .transform((r) =>
    ParentSubmissionRow.parse({
      id: r.id,
      campId: r.camp_id,
      childId: r.child_id,
      parentLinkId: r.parent_link_id,
      kind: r.kind,
      schemaVersion: r.schema_version,
      payload: r.payload,
      declarationDate: r.declaration_date,
      submittedAt: r.submitted_at,
    }),
  );

const reviewPayload = z
  .object({
    id: z.string(),
    camp_id: z.string(),
    submission_id: z.string(),
    outcome: z.string(),
    note: z.string().nullable(),
    reviewed_by_id: z.string().nullable(),
    reviewed_by_name: z.string(),
    device_id: z.string(),
    recorded_at: instant,
    received_at: instant,
  })
  .transform((r) =>
    SubmissionReviewRow.parse({
      id: r.id,
      campId: r.camp_id,
      submissionId: r.submission_id,
      outcome: r.outcome,
      note: r.note,
      reviewedById: r.reviewed_by_id,
      reviewedByName: r.reviewed_by_name,
      deviceId: r.device_id,
      recordedAt: r.recorded_at,
      receivedAt: r.received_at,
    }),
  );

export type ChangeRecord = {
  seq: bigint;
  entity: SyncEntity;
  rowId: string;
  op: 'upsert' | 'delete';
  payload: unknown;
};

/** One `sync_changes` row as the contract's `Change`. */
export function toChange(row: ChangeRecord): Change {
  const seq = Number(row.seq);
  if (row.op === 'delete') return { seq, entity: row.entity, op: 'delete', rowId: row.rowId };
  const base = { seq, op: 'upsert' as const, rowId: row.rowId };
  switch (row.entity) {
    case 'camp':
      return { ...base, entity: 'camp', data: campPayload.parse(row.payload) };
    case 'camp_member':
      return { ...base, entity: 'camp_member', data: memberPayload.parse(row.payload) };
    case 'child':
      return { ...base, entity: 'child', data: childPayload.parse(row.payload) };
    case 'medication_plan':
      return { ...base, entity: 'medication_plan', data: planPayload.parse(row.payload) };
    case 'dose_event':
      return { ...base, entity: 'dose_event', data: dosePayload.parse(row.payload) };
    case 'diary_entry':
      return { ...base, entity: 'diary_entry', data: diaryPayload.parse(row.payload) };
    case 'parent_link':
      return { ...base, entity: 'parent_link', data: parentLinkPayload.parse(row.payload) };
    case 'parent_submission':
      return { ...base, entity: 'parent_submission', data: submissionPayload.parse(row.payload) };
    case 'submission_review':
      return { ...base, entity: 'submission_review', data: reviewPayload.parse(row.payload) };
    case 'child_document':
      return { ...base, entity: 'child_document', data: documentPayload.parse(row.payload) };
  }
}
