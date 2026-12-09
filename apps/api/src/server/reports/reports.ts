import type {
  ParentReportRequest,
  ParentReportResponse,
  PublishReportsResponse,
  ReportEntry,
  ReportMedication,
} from '@zdravka/contracts';
import { BodyPoint } from '@zdravka/contracts';
import { slotKey, slotState, type SlotEvent, type SlotState } from '@zdravka/domain';
import { z } from 'zod';
import { ApiError } from '../../http/errors.ts';
import type { AuthContext } from '../auth/session.ts';
import { authorize } from '../auth/policies.ts';
import type { ParentScope, Tx } from '../db/request-context.ts';
import { parentCamp } from '../parents/parent.ts';

const isoDate = (date: Date) => date.toISOString().slice(0, 10);

/**
 * US-19: the medic publishes every family's report once the camp has
 * ended. Idempotent: publishing again keeps the first time.
 */
export async function publishReports(
  tx: Tx,
  ctx: AuthContext,
  campId: string,
  now = new Date(),
): Promise<PublishReportsResponse> {
  await authorize(tx, ctx, campId, 'reports.publish');
  const camp = await tx.camp.findUnique({
    where: { id: campId },
    select: { endsOn: true, timezone: true, reportsPublishedAt: true },
  });
  if (!camp) throw new ApiError(403, 'forbidden', 'Not allowed in this camp');
  if (camp.reportsPublishedAt) return { reportsPublishedAt: camp.reportsPublishedAt.toISOString() };
  const today = new Intl.DateTimeFormat('en-CA', { timeZone: camp.timezone }).format(now);
  if (today < isoDate(camp.endsOn)) {
    throw new ApiError(409, 'camp_running', 'Reports can be published on the last day of the camp or later');
  }
  await tx.camp.update({
    where: { id: campId },
    data: { reportsPublishedAt: now, version: { increment: 1 } },
    select: { id: true },
  });
  await tx.auditEvent.create({
    data: { campId, action: 'reports_published', actorUserId: ctx.userId, targetId: campId },
    select: { id: true },
  });
  return { reportsPublishedAt: now.toISOString() };
}

export type ReportDose = SlotEvent & { planId: string; slotAt: string | null };
export type ReportDoseReview = { doseEventId: string; outcome: string | null; recordedAt: string };
export type DoseCounts = { given: number; refused: number };

/** How many doses a given slot stands for (US-08: the medic's review decides a double dose). */
function givenDoses(state: SlotState, reviews: readonly ReportDoseReview[]): number {
  const decision = reviews.reduce<ReportDoseReview | null>(
    (latest, review) => (latest === null || review.recordedAt > latest.recordedAt ? review : latest),
    null,
  );
  if (decision?.outcome === 'one_dose_given') return 1;
  if (decision?.outcome === 'two_doses_given') return 2;
  return Math.max(1, state.givenEvents.length);
}

/**
 * Given and refused doses per plan, by each slot's state as *Dnes* shows it
 * (ADR-0008 § Slot state): the latest standing record of a slot decides, and
 * an undo cancels only its own phone's record (QA-API-5, QA-API-6). A given
 * slot is one dose; when two phones gave it, the medic's latest dose review
 * decides (one or two doses), and until then every phone's dose counts
 * (QA-API-8). A dose without a slot (as needed) stands alone.
 */
export function doseCounts(
  doses: readonly ReportDose[],
  reviews: readonly ReportDoseReview[],
): Map<string, DoseCounts> {
  const slots = new Map<string, ReportDose[]>();
  for (const dose of doses) {
    const key = dose.slotAt === null ? dose.id : slotKey({ planId: dose.planId, slotAt: dose.slotAt });
    slots.set(key, [...(slots.get(key) ?? []), dose]);
  }
  const reviewsOf = new Map<string, ReportDoseReview[]>();
  for (const review of reviews) {
    reviewsOf.set(review.doseEventId, [...(reviewsOf.get(review.doseEventId) ?? []), review]);
  }
  const counts = new Map<string, DoseCounts>();
  for (const events of slots.values()) {
    const planId = events[0]?.planId;
    if (planId === undefined) continue;
    const state = slotState(events);
    const current = counts.get(planId) ?? { given: 0, refused: 0 };
    if (state.status === 'refused') current.refused += 1;
    if (state.status === 'given') {
      current.given += givenDoses(
        state,
        state.history.flatMap((event) => reviewsOf.get(event.id) ?? []),
      );
    }
    counts.set(planId, current);
  }
  return counts;
}

/** Entries that nothing corrects, visible or not: an internal correction still retires the original (QA-API-7). */
export function currentEntries<E extends { id: string }>(
  entries: readonly E[],
  supersededIds: ReadonlySet<string>,
): E[] {
  return entries.filter((entry) => !supersededIds.has(entry.id));
}

/**
 * A report, or the gate's refusal. A refusal is returned, not thrown: the
 * failure counter must be committed, and an error thrown inside the request
 * transaction would roll it back (H-2). The route throws it after commit.
 */
export type ParentReportResult = { ok: true; report: ParentReportResponse } | { ok: false; error: ApiError };

const reviewRow = z
  .object({ doseEventId: z.string(), outcome: z.string().nullable(), recordedAt: z.date() })
  .transform((row) => ({ ...row, recordedAt: row.recordedAt.toISOString() }));

const gateOutcome = z.object({
  outcome: z.enum(['ok', 'mismatch', 'locked']),
  attempts_left: z.number().int(),
});

/**
 * `POST /parent/report` (B3, US-19): the family's report behind the link
 * plus the child's birth date. Only `parent_visible` entries (RLS enforces
 * it too). Every successful view is audited.
 */
export async function parentReport(
  tx: Tx,
  scope: ParentScope,
  input: ParentReportRequest,
): Promise<ParentReportResult> {
  const camp = await parentCamp(tx);
  const child = await tx.child.findUnique({ where: { id: scope.childId }, select: { firstName: true } });
  if (!camp.reportsPublishedAt || !child) throw new ApiError(403, 'forbidden', 'The report is not published');
  // The link already names the child; the date proves the reader knows them (T-22). Five wrong
  // dates in 24 h lock the report for this link (H-2); RL_PARENT bounds the rate on top.
  const rows = await tx.$queryRaw<unknown[]>`
    select outcome, attempts_left from app.check_report_birth_date(${input.birthDate}::date)`;
  const gate = gateOutcome.parse(rows[0]);
  if (gate.outcome === 'locked') {
    return { ok: false, error: new ApiError(403, 'report_locked', 'The report is locked for this link') };
  }
  if (gate.outcome === 'mismatch') {
    return {
      ok: false,
      error: new ApiError(403, 'birth_date_mismatch', 'The birth date does not match', {
        attemptsLeft: gate.attempts_left,
      }),
    };
  }

  const [plans, doses, diary, superseded, reviews] = await Promise.all([
    tx.medicationPlan.findMany({
      where: { childId: scope.childId },
      select: { id: true, drugName: true, doseText: true, asNeeded: true },
      orderBy: { drugName: 'asc' },
    }),
    tx.doseEvent.findMany({
      where: { childId: scope.childId },
      select: {
        id: true,
        planId: true,
        slotAt: true,
        status: true,
        recordedAt: true,
        recordedByName: true,
        deviceId: true,
      },
    }),
    tx.diaryEntry.findMany({
      where: { childId: scope.childId, parentVisible: true },
      select: {
        id: true,
        kind: true,
        occurredAt: true,
        summary: true,
        details: true,
        bodyView: true,
        bodyX: true,
        bodyY: true,
        bodyRegion: true,
      },
      orderBy: { occurredAt: 'asc' },
    }),
    // Entries and reviews the parent link cannot read (RLS) still shape the report.
    tx.$queryRaw<unknown[]>`select id::text as id from app.report_superseded_entry_ids() as id`,
    tx.$queryRaw<unknown[]>`
      select dose_event_id::text as "doseEventId", outcome, recorded_at as "recordedAt"
        from app.report_dose_reviews()`,
  ]);
  const counts = doseCounts(
    doses.map((dose) => ({
      ...dose,
      slotAt: dose.slotAt?.toISOString() ?? null,
      recordedAt: dose.recordedAt.toISOString(),
    })),
    z.array(reviewRow).parse(reviews),
  );
  const medications: ReportMedication[] = plans.map((plan) => ({
    drugName: plan.drugName,
    doseText: plan.doseText,
    asNeeded: plan.asNeeded,
    ...(counts.get(plan.id) ?? { given: 0, refused: 0 }),
  }));
  const supersededIds = new Set(
    z
      .array(z.object({ id: z.string() }))
      .parse(superseded)
      .map((row) => row.id),
  );
  const entries: ReportEntry[] = currentEntries(diary, supersededIds)
    .filter((entry) => entry.kind !== 'dose_review')
    .map((entry) => {
      const point = BodyPoint.safeParse({
        view: entry.bodyView,
        x: entry.bodyX,
        y: entry.bodyY,
        region: entry.bodyRegion,
      });
      return {
        kind: entry.kind,
        occurredAt: entry.occurredAt.toISOString(),
        summary: entry.summary,
        details: entry.details,
        bodyPoint: point.success ? point.data : null,
      };
    });
  await tx.auditEvent.create({
    data: {
      campId: scope.campId,
      action: 'report_viewed',
      actorParentLinkId: scope.linkId,
      targetId: scope.childId,
    },
    select: { id: true },
  });
  return {
    ok: true,
    report: {
      child: { firstName: child.firstName },
      camp: {
        name: camp.name,
        startsOn: isoDate(camp.startsOn),
        endsOn: isoDate(camp.endsOn),
        timezone: camp.timezone,
      },
      medications,
      entries,
      publishedAt: camp.reportsPublishedAt.toISOString(),
    },
  };
}
