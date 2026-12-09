import type {
  ParentReportRequest,
  ParentReportResponse,
  PublishReportsResponse,
  ReportEntry,
  ReportMedication,
} from '@zdravka/contracts';
import { BodyPoint } from '@zdravka/contracts';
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

type DoseRow = { planId: string; status: string };

/** Given and refused per plan; an `undone` cancels one earlier `given` (M3 undo). */
export function doseCounts(doses: readonly DoseRow[]): Map<string, { given: number; refused: number }> {
  const counts = new Map<string, { given: number; refused: number }>();
  for (const dose of doses) {
    const current = counts.get(dose.planId) ?? { given: 0, refused: 0 };
    if (dose.status === 'given') current.given += 1;
    else if (dose.status === 'refused') current.refused += 1;
    else if (dose.status === 'undone') current.given = Math.max(0, current.given - 1);
    counts.set(dose.planId, current);
  }
  return counts;
}

/** The latest version of each correction chain: entries nobody supersedes. */
export function currentEntries<E extends { id: string; supersedesId: string | null }>(
  entries: readonly E[],
): E[] {
  const superseded = new Set(entries.flatMap((entry) => (entry.supersedesId ? [entry.supersedesId] : [])));
  return entries.filter((entry) => !superseded.has(entry.id));
}

/**
 * A report, or the gate's refusal. A refusal is returned, not thrown: the
 * failure counter must be committed, and an error thrown inside the request
 * transaction would roll it back (H-2). The route throws it after commit.
 */
export type ParentReportResult = { ok: true; report: ParentReportResponse } | { ok: false; error: ApiError };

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

  const [plans, doses, diary] = await Promise.all([
    tx.medicationPlan.findMany({
      where: { childId: scope.childId },
      select: { id: true, drugName: true, doseText: true, asNeeded: true },
      orderBy: { drugName: 'asc' },
    }),
    tx.doseEvent.findMany({
      where: { childId: scope.childId },
      select: { planId: true, status: true },
      orderBy: { recordedAt: 'asc' },
    }),
    tx.diaryEntry.findMany({
      where: { childId: scope.childId, parentVisible: true },
      select: {
        id: true,
        kind: true,
        occurredAt: true,
        summary: true,
        details: true,
        supersedesId: true,
        bodyView: true,
        bodyX: true,
        bodyY: true,
        bodyRegion: true,
      },
      orderBy: { occurredAt: 'asc' },
    }),
  ]);
  const counts = doseCounts(doses);
  const medications: ReportMedication[] = plans.map((plan) => ({
    drugName: plan.drugName,
    doseText: plan.doseText,
    asNeeded: plan.asNeeded,
    ...(counts.get(plan.id) ?? { given: 0, refused: 0 }),
  }));
  const entries: ReportEntry[] = currentEntries(diary)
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
