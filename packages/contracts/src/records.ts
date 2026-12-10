import { z } from 'zod';
import { Instant, multilineText, personText, Uuid } from './common.ts';

/**
 * `absent` ("not here") keeps the slot open for a re-reminder; `undone` is the
 * undo of a mistaken record — the slot is open again (latest record wins).
 */
export const DoseStatus = z.enum(['given', 'refused', 'absent', 'skipped', 'undone']);
export type DoseStatus = z.infer<typeof DoseStatus>;

/**
 * One dose event (append-only, US-06). `slotAt` is the scheduled instant, null
 * for as-needed doses. Who and which device recorded it is set by the server.
 */
export const DoseEventInput = z
  .object({
    id: Uuid,
    campId: Uuid,
    childId: Uuid,
    planId: Uuid,
    slotAt: Instant.nullable(),
    status: DoseStatus,
    note: multilineText(500).nullable(),
    recordedAt: Instant,
  })
  .strict();
export type DoseEventInput = z.infer<typeof DoseEventInput>;

export const BodyView = z.enum(['front', 'back']);
export const BodyPoint = z
  .object({
    view: BodyView,
    x: z.number().min(0).max(1),
    y: z.number().min(0).max(1),
    region: z.string().max(40),
  })
  .strict();
export type BodyPoint = z.infer<typeof BodyPoint>;

export const DiaryEntryKind = z.enum([
  'injury',
  'illness',
  'tick',
  'prn_medication',
  'follow_up',
  'dose_review',
  'observation',
  'parent_contact',
]);
export type DiaryEntryKind = z.infer<typeof DiaryEntryKind>;

const EntryBase = z.object({
  id: Uuid,
  campId: Uuid,
  childId: Uuid,
  occurredAt: Instant,
  recordedAt: Instant,
  summary: personText(1, 140),
  details: multilineText(4000).nullable(),
  supersedesId: Uuid.nullable(),
  parentVisible: z.boolean(),
});

export const TickData = z.object({ removedWhole: z.boolean(), removedAt: Instant.nullable() }).strict();
export const FollowUpData = z
  .object({ check: z.enum(['day3', 'day14']), finding: z.enum(['ok', 'redness', 'fever', 'other']) })
  .strict();
export const InjuryData = z.object({ treatment: multilineText(500).nullable() }).strict();
export const IllnessData = z.object({ temperatureC: z.number().min(34).max(43).nullable() }).strict();
export const PrnData = z.object({ planId: Uuid, dose: personText(1, 100) }).strict();
export const DoseReviewData = z
  .object({ outcome: z.enum(['one_dose_given', 'two_doses_given', 'unclear']) })
  .strict();
export const EmptyData = z.object({}).strict();
/** *Kontakt s rodičem* (A4): with whom and how; the content goes to the summary and details. */
export const ContactChannel = z.enum(['phone', 'in_person', 'message']);
export const ParentContactData = z
  .object({ contactName: personText(1, 80).nullable(), channel: ContactChannel })
  .strict();

/**
 * A diary entry (append-only, US-09…US-11). A correction is a new entry with
 * `supersedesId`. `data` is validated per kind; the database keeps it as JSON.
 */
export const DiaryEntryInput = z.discriminatedUnion('kind', [
  EntryBase.extend({ kind: z.literal('tick'), bodyPoint: BodyPoint, data: TickData }).strict(),
  EntryBase.extend({ kind: z.literal('follow_up'), followUpOfId: Uuid, data: FollowUpData }).strict(),
  EntryBase.extend({ kind: z.literal('injury'), bodyPoint: BodyPoint.nullable(), data: InjuryData }).strict(),
  EntryBase.extend({ kind: z.literal('illness'), data: IllnessData }).strict(),
  EntryBase.extend({ kind: z.literal('prn_medication'), data: PrnData }).strict(),
  EntryBase.extend({
    kind: z.literal('dose_review'),
    resolvesDoseEventId: Uuid,
    data: DoseReviewData,
  }).strict(),
  EntryBase.extend({ kind: z.literal('observation'), data: EmptyData }).strict(),
  EntryBase.extend({ kind: z.literal('parent_contact'), data: ParentContactData }).strict(),
]);
export type DiaryEntryInput = z.infer<typeof DiaryEntryInput>;
