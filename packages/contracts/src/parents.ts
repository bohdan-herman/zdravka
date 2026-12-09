import { z } from 'zod';
import { InsurerCode, TimeOfDay } from './children.ts';
import { Instant, IsoDate, multilineText, personText, TimeZone, Uuid } from './common.ts';

/**
 * Parent links (US-13): a capability token in the URL fragment `#t=…`; only
 * its SHA-256 is stored. Base64url of 256 random bits, 43 characters.
 */
export const ParentLinkToken = z.string().regex(/^[A-Za-z0-9_-]{43}$/);
export const PARENT_LINK_SCHEME = 'ParentLink';

/** `POST /api/v1/camps/{campId}/parent-links` — the child's previous link is revoked. */
export const CreateParentLinkRequest = z.object({ childId: Uuid }).strict();
export type CreateParentLinkRequest = z.infer<typeof CreateParentLinkRequest>;

export const ParentLinkDto = z.object({ id: Uuid, url: z.url(), expiresAt: Instant }).strict();
export type ParentLinkDto = z.infer<typeof ParentLinkDto>;

/** `GET /api/v1/parent/context` — only what the form needs: a first name, never more. */
export const ParentContextResponse = z
  .object({
    child: z.object({ firstName: z.string() }).strict(),
    camp: z
      .object({
        name: z.string(),
        startsOn: IsoDate,
        endsOn: IsoDate,
        timezone: TimeZone,
        isDemo: z.boolean(),
      })
      .strict(),
    /** Today in the camp's time zone: the server, not the phone, decides the declaration date (B2). */
    today: IsoDate,
    submitted: z
      .object({
        questionnaire: Instant.nullable(),
        declaration: Instant.nullable(),
        /** The name the parent signed with, shown back as *Prohlášení je podepsané (…)*. */
        declarationSigner: z.string().nullable(),
      })
      .strict(),
    open: z.object({ questionnaire: z.boolean(), declaration: z.boolean(), report: z.boolean() }).strict(),
  })
  .strict();
export type ParentContextResponse = z.infer<typeof ParentContextResponse>;

export const ParentDocumentKind = z.enum([
  'health_certificate',
  'insurance_card',
  'declaration_signature',
  'other',
]);
export type ParentDocumentKind = z.infer<typeof ParentDocumentKind>;

/** Uploads accepted from parents and medics (ADR-0007): checked against magic bytes on PUT. */
export const UploadContentType = z.enum(['image/jpeg', 'image/png', 'application/pdf']);
export type UploadContentType = z.infer<typeof UploadContentType>;
export const MAX_UPLOAD_BYTES = 8 * 1024 * 1024;
export const Sha256Hex = z.string().regex(/^[0-9a-f]{64}$/);

/** `POST /api/v1/parent/documents` — announces a file; the bytes follow with `PUT /files/{id}`. */
export const ParentDocumentRequest = z
  .object({
    clientDocumentId: Uuid,
    kind: ParentDocumentKind,
    contentType: UploadContentType,
    byteSize: z.number().int().min(1).max(MAX_UPLOAD_BYTES),
    sha256: Sha256Hex,
  })
  .strict();
export type ParentDocumentRequest = z.infer<typeof ParentDocumentRequest>;

export const ParentDocumentResponse = z.object({ documentId: Uuid, uploadPath: z.string() }).strict();
export type ParentDocumentResponse = z.infer<typeof ParentDocumentResponse>;

/** A guardian's phone: digits and single spaces, an optional leading `+`. */
export const GuardianPhone = z
  .string()
  .trim()
  .regex(/^\+?[0-9 ]{9,16}$/);

export const ParentMedicine = z
  .object({
    name: personText(1, 100),
    dose: z.string().trim().max(100),
    times: z.array(TimeOfDay).max(6),
    asNeeded: z.boolean(),
    notes: z.string().trim().max(300).optional(),
  })
  .strict();
export type ParentMedicine = z.infer<typeof ParentMedicine>;

export const QuestionnairePayload = z
  .object({
    schemaVersion: z.literal(1),
    guardian: z.object({ name: personText(2, 100), phone: GuardianPhone }).strict(),
    insurerCode: InsurerCode,
    allergies: multilineText(1000),
    conditions: multilineText(1000),
    medicines: z.array(ParentMedicine).max(10),
    documentIds: z.array(Uuid).max(5),
  })
  .strict();
export type QuestionnairePayload = z.infer<typeof QuestionnairePayload>;

export const DeclarationPayload = z
  .object({
    schemaVersion: z.literal(1),
    /** Equals the camp's first day or the day before, in camp time (`packages/domain`). */
    declarationDate: IsoDate,
    signerName: personText(2, 100),
    statements: z
      .object({ noSymptoms: z.literal(true), noQuarantine: z.literal(true), noKnownContact: z.literal(true) })
      .strict(),
    /**
     * `drawn`: an uploaded PNG of the signature. `typed`: the approved
     * accessible alternative where the typed name and the ticked statements
     * sign (03 § Signature pad).
     */
    signature: z.discriminatedUnion('method', [
      z.object({ method: z.literal('drawn'), documentId: Uuid }).strict(),
      z.object({ method: z.literal('typed') }).strict(),
    ]),
  })
  .strict();
export type DeclarationPayload = z.infer<typeof DeclarationPayload>;

/** `POST /api/v1/parent/submissions` — idempotent per link and `clientSubmissionId`. */
export const ParentSubmissionRequest = z.discriminatedUnion('kind', [
  z
    .object({ clientSubmissionId: Uuid, kind: z.literal('questionnaire'), payload: QuestionnairePayload })
    .strict(),
  z
    .object({ clientSubmissionId: Uuid, kind: z.literal('declaration'), payload: DeclarationPayload })
    .strict(),
]);
export type ParentSubmissionRequest = z.infer<typeof ParentSubmissionRequest>;

export const ParentSubmissionResponse = z.object({ id: Uuid, submittedAt: Instant }).strict();
export type ParentSubmissionResponse = z.infer<typeof ParentSubmissionResponse>;

/** `PUT /api/v1/me/devices/{deviceId}` — push registration (ADR-0009, Android build only). */
export const RegisterDeviceRequest = z
  .object({
    platform: z.enum(['ios', 'android']),
    appVersion: z.string().trim().min(1).max(40),
    pushToken: z
      .string()
      .regex(/^ExponentPushToken\[[A-Za-z0-9_-]{10,200}\]$/)
      .nullable(),
  })
  .strict();
export type RegisterDeviceRequest = z.infer<typeof RegisterDeviceRequest>;

/** Review of an inbox item (append-only, US-15), from a medic device through sync. */
export const ReviewOutcome = z.enum(['accepted', 'dismissed', 'flagged']);
export type ReviewOutcome = z.infer<typeof ReviewOutcome>;
export const SubmissionReviewInput = z
  .object({
    id: Uuid,
    campId: Uuid,
    submissionId: Uuid,
    outcome: ReviewOutcome,
    note: multilineText(500).nullable(),
    recordedAt: Instant,
  })
  .strict();
export type SubmissionReviewInput = z.infer<typeof SubmissionReviewInput>;
