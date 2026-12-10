import { z } from 'zod';
import { Instant, IsoDate, Uuid } from './common.ts';
import { BodyPoint, DiaryEntryKind } from './records.ts';
import { MAX_UPLOAD_BYTES, Sha256Hex, UploadContentType } from './parents.ts';

/** Kinds a medic photographs into the child card (03 § File capture). */
export const StaffDocumentKind = z.enum(['health_certificate', 'insurance_card', 'prescription', 'other']);
export type StaffDocumentKind = z.infer<typeof StaffDocumentKind>;
export const DocumentKind = z.enum([...StaffDocumentKind.options, 'declaration_signature']);
export type DocumentKind = z.infer<typeof DocumentKind>;

/** `POST /api/v1/camps/{campId}/documents` (M6.2) — medic only; the id is the device's. */
export const StaffDocumentRequest = z
  .object({
    id: Uuid,
    childId: Uuid,
    kind: StaffDocumentKind,
    contentType: UploadContentType,
    byteSize: z.number().int().min(1).max(MAX_UPLOAD_BYTES),
    sha256: Sha256Hex,
  })
  .strict();
export type StaffDocumentRequest = z.infer<typeof StaffDocumentRequest>;

/** Document metadata on medic devices (sync entity `child_document`); the bytes come from `GET /files/{id}`. */
export const ChildDocumentRow = z
  .object({
    id: Uuid,
    campId: Uuid,
    childId: Uuid,
    kind: DocumentKind,
    status: z.enum(['pending_upload', 'stored', 'rejected']),
    contentType: UploadContentType,
    byteSize: z.number().int(),
    sha256: Sha256Hex,
    fromParent: z.boolean(),
    sourceSubmissionId: Uuid.nullable(),
    storedAt: Instant.nullable(),
    deletedAt: Instant.nullable(),
    createdAt: Instant,
    version: z.number().int(),
  })
  .strict();
export type ChildDocumentRow = z.infer<typeof ChildDocumentRow>;

/** `POST /api/v1/camps/{campId}/reports/publish` (US-19) — medic only, after the camp. */
export const PublishReportsResponse = z.object({ reportsPublishedAt: Instant }).strict();
export type PublishReportsResponse = z.infer<typeof PublishReportsResponse>;

/** `POST /api/v1/parent/report` (B3): the birth date is a second factor next to the link (T-22). */
export const ParentReportRequest = z.object({ birthDate: IsoDate }).strict();
export type ParentReportRequest = z.infer<typeof ParentReportRequest>;

export const ReportEntry = z
  .object({
    kind: DiaryEntryKind,
    occurredAt: Instant,
    summary: z.string(),
    details: z.string().nullable(),
    bodyPoint: BodyPoint.nullable(),
  })
  .strict();
export type ReportEntry = z.infer<typeof ReportEntry>;

export const ReportMedication = z
  .object({
    drugName: z.string(),
    doseText: z.string(),
    asNeeded: z.boolean(),
    given: z.number().int(),
    refused: z.number().int(),
  })
  .strict();
export type ReportMedication = z.infer<typeof ReportMedication>;

export const ParentReportResponse = z
  .object({
    child: z.object({ firstName: z.string() }).strict(),
    camp: z.object({ name: z.string(), startsOn: IsoDate, endsOn: IsoDate, timezone: z.string() }).strict(),
    medications: z.array(ReportMedication),
    entries: z.array(ReportEntry),
    publishedAt: Instant,
  })
  .strict();
export type ParentReportResponse = z.infer<typeof ParentReportResponse>;
