import type { Mutation, MutationResult } from '@zdravka/contracts';
import type { Tx } from '../db/request-context.ts';
import { applied, rejected, type PushScope, type Results } from './scope.ts';

type DoseMutation = Extract<Mutation, { type: 'dose.record' }>;
type DiaryMutation = Extract<Mutation, { type: 'diary.append' }>;
type ReviewMutation = Extract<Mutation, { type: 'review.append' }>;

/**
 * Append-only rows that were not inserted already exist: a re-send of the
 * caller's own row under a new mutation id is harmless (`applied`); a row
 * of anyone else, or of another camp (invisible under RLS), is `id_taken`.
 */
function settle<M extends Mutation>(
  mutations: readonly M[],
  rowId: (m: M) => string,
  inserted: ReadonlySet<string>,
  mine: ReadonlySet<string>,
  results: Results,
) {
  for (const m of mutations) {
    const id = rowId(m);
    const result: MutationResult =
      inserted.has(id) || mine.has(id) ? applied(m, null) : rejected(m, 'id_taken');
    results.set(m.mutationId, result);
  }
}

/** All dose events of a push in one multi-row INSERT (spike A: batch, don't loop). */
export async function insertDoses(
  tx: Tx,
  scope: PushScope,
  mutations: readonly DoseMutation[],
  results: Results,
) {
  if (mutations.length === 0) return;
  const created = await tx.doseEvent.createManyAndReturn({
    data: mutations.map(({ dose }) => ({
      id: dose.id,
      campId: scope.campId,
      childId: dose.childId,
      planId: dose.planId,
      slotAt: dose.slotAt === null ? null : new Date(dose.slotAt),
      status: dose.status,
      note: dose.note,
      recordedById: scope.ctx.userId,
      recordedByName: scope.member.displayName,
      deviceId: scope.deviceId,
      recordedAt: new Date(dose.recordedAt),
    })),
    skipDuplicates: true,
    select: { id: true },
  });
  const inserted = new Set(created.map((row) => row.id));
  const missing = mutations.map((m) => m.dose.id).filter((id) => !inserted.has(id));
  const mine =
    missing.length === 0
      ? []
      : await tx.doseEvent.findMany({
          where: { id: { in: missing }, campId: scope.campId, recordedById: scope.ctx.userId },
          select: { id: true },
        });
  settle(mutations, (m) => m.dose.id, inserted, new Set(mine.map((row) => row.id)), results);
}

export async function insertDiaryEntries(
  tx: Tx,
  scope: PushScope,
  mutations: readonly DiaryMutation[],
  results: Results,
) {
  if (mutations.length === 0) return;
  const created = await tx.diaryEntry.createManyAndReturn({
    data: mutations.map(({ entry }) => {
      const point = 'bodyPoint' in entry ? entry.bodyPoint : null;
      return {
        id: entry.id,
        campId: scope.campId,
        childId: entry.childId,
        kind: entry.kind,
        occurredAt: new Date(entry.occurredAt),
        summary: entry.summary,
        details: entry.details,
        bodyView: point?.view ?? null,
        bodyX: point?.x ?? null,
        bodyY: point?.y ?? null,
        bodyRegion: point?.region ?? null,
        // zod-validated plain JSON (strings, numbers, booleans, null) per kind.
        data: entry.data,
        supersedesId: entry.supersedesId,
        followUpOfId: entry.kind === 'follow_up' ? entry.followUpOfId : null,
        resolvesDoseEventId: entry.kind === 'dose_review' ? entry.resolvesDoseEventId : null,
        parentVisible: entry.parentVisible,
        recordedById: scope.ctx.userId,
        recordedByName: scope.member.displayName,
        deviceId: scope.deviceId,
        recordedAt: new Date(entry.recordedAt),
      };
    }),
    skipDuplicates: true,
    select: { id: true },
  });
  const inserted = new Set(created.map((row) => row.id));
  const missing = mutations.map((m) => m.entry.id).filter((id) => !inserted.has(id));
  const mine =
    missing.length === 0
      ? []
      : await tx.diaryEntry.findMany({
          where: { id: { in: missing }, campId: scope.campId, recordedById: scope.ctx.userId },
          select: { id: true },
        });
  settle(mutations, (m) => m.entry.id, inserted, new Set(mine.map((row) => row.id)), results);
}

/** Inbox reviews (US-15): append-only, the reviewer comes from the session. */
export async function insertReviews(
  tx: Tx,
  scope: PushScope,
  mutations: readonly ReviewMutation[],
  results: Results,
) {
  if (mutations.length === 0) return;
  const created = await tx.submissionReview.createManyAndReturn({
    data: mutations.map(({ review }) => ({
      id: review.id,
      campId: scope.campId,
      submissionId: review.submissionId,
      outcome: review.outcome,
      note: review.note,
      reviewedById: scope.ctx.userId,
      reviewedByName: scope.member.displayName,
      deviceId: scope.deviceId,
      recordedAt: new Date(review.recordedAt),
    })),
    skipDuplicates: true,
    select: { id: true },
  });
  const inserted = new Set(created.map((row) => row.id));
  const missing = mutations.map((m) => m.review.id).filter((id) => !inserted.has(id));
  const mine =
    missing.length === 0
      ? []
      : await tx.submissionReview.findMany({
          where: { id: { in: missing }, campId: scope.campId, reviewedById: scope.ctx.userId },
          select: { id: true },
        });
  settle(mutations, (m) => m.review.id, inserted, new Set(mine.map((row) => row.id)), results);
}
