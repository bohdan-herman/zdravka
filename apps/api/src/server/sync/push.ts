import {
  MutationResult,
  type Mutation,
  type PushRequest,
  type PushResponse,
  type RejectCode,
} from '@zdravka/contracts';
import { Prisma } from '../../generated/prisma/client.ts';
import { log } from '../../http/logger.ts';
import { authorize, can, type CampAction } from '../auth/policies.ts';
import type { AuthContext } from '../auth/session.ts';
import type { Tx } from '../db/request-context.ts';
import { upsertChild, upsertPlan } from './apply-mutable.ts';
import { insertDiaryEntries, insertDoses, insertReviews } from './apply-records.ts';
import { loadReferences } from './references.ts';
import { rejected, type PushScope, type Results } from './scope.ts';

/** The server rejects device clocks this far ahead (ADR-0008 § Clocks). */
export const MAX_CLOCK_AHEAD_MS = 10 * 60 * 1000;

const ACTION_BY_TYPE: Record<Mutation['type'], CampAction> = {
  'child.upsert': 'children.write',
  'plan.upsert': 'plans.write',
  'dose.record': 'dose.record',
  'diary.append': 'diary.append',
  'review.append': 'submissions.review',
};

function entityCampId(m: Mutation): string {
  switch (m.type) {
    case 'child.upsert':
      return m.child.campId;
    case 'plan.upsert':
      return m.plan.campId;
    case 'dose.record':
      return m.dose.campId;
    case 'diary.append':
      return m.entry.campId;
    case 'review.append':
      return m.review.campId;
  }
}

function recordedAt(m: Mutation): string | null {
  if (m.type === 'dose.record') return m.dose.recordedAt;
  if (m.type === 'diary.append') return m.entry.recordedAt;
  if (m.type === 'review.append') return m.review.recordedAt;
  return null;
}

/** Checks that need no database: camp, role, clock. */
function precheck(m: Mutation, scope: PushScope, closed: boolean, now: number): RejectCode | null {
  if (entityCampId(m) !== scope.campId) return 'invalid';
  if (closed) return 'camp_closed';
  if (!can(scope.member.role, ACTION_BY_TYPE[m.type])) return 'forbidden';
  const at = recordedAt(m);
  if (at !== null && Date.parse(at) > now + MAX_CLOCK_AHEAD_MS) return 'invalid';
  return null;
}

/**
 * Applies a group of mutations with a constant number of statements: one
 * reference lookup, single-writer rows one statement each (rare: medic
 * edits), then one multi-row INSERT per append-only table. Tables are
 * applied parents first (children → plans → doses → diary → reviews); within a table
 * the device's order is kept.
 */
async function applyGroup(tx: Tx, scope: PushScope, mutations: readonly Mutation[]): Promise<Results> {
  const results: Results = new Map();
  const refs = await loadReferences(tx, scope.campId, mutations);

  for (const m of mutations) {
    if (m.type !== 'child.upsert') continue;
    const result = await upsertChild(tx, scope, m);
    results.set(m.mutationId, result);
    if (result.status === 'applied') refs.children.add(m.child.id);
  }
  for (const m of mutations) {
    if (m.type !== 'plan.upsert') continue;
    if (!refs.children.has(m.plan.childId)) {
      results.set(m.mutationId, rejected(m, 'not_found'));
      continue;
    }
    const result = await upsertPlan(tx, scope, m);
    results.set(m.mutationId, result);
    if (result.status === 'applied') refs.plans.set(m.plan.id, m.plan.childId);
  }

  const doses = mutations.filter((m) => m.type === 'dose.record');
  const validDoses = doses.filter((m) => refs.plans.get(m.dose.planId) === m.dose.childId);
  for (const m of doses) if (!validDoses.includes(m)) results.set(m.mutationId, rejected(m, 'not_found'));
  await insertDoses(tx, scope, validDoses, results);
  for (const m of validDoses) {
    if (results.get(m.mutationId)?.status === 'applied') refs.doses.set(m.dose.id, m.dose.childId);
  }

  const entries = mutations.filter((m) => m.type === 'diary.append');
  // Entries of this push may refer to each other (a correction of an entry made offline).
  for (const m of entries) refs.diary.set(m.entry.id, m.entry.childId);
  // A reference must name a record of the same child, not just of the same camp (QA-API-1/2/3).
  const validEntries = entries.filter(({ entry }) => {
    if (!refs.children.has(entry.childId)) return false;
    if (entry.supersedesId && refs.diary.get(entry.supersedesId) !== entry.childId) return false;
    if (entry.kind === 'follow_up' && refs.diary.get(entry.followUpOfId) !== entry.childId) return false;
    if (entry.kind === 'dose_review' && refs.doses.get(entry.resolvesDoseEventId) !== entry.childId) {
      return false;
    }
    if (entry.kind === 'prn_medication' && refs.plans.get(entry.data.planId) !== entry.childId) return false;
    return true;
  });
  for (const m of entries) if (!validEntries.includes(m)) results.set(m.mutationId, rejected(m, 'not_found'));
  await insertDiaryEntries(tx, scope, validEntries, results);

  const reviews = mutations.filter((m) => m.type === 'review.append');
  const validReviews = reviews.filter((m) => refs.submissions.has(m.review.submissionId));
  for (const m of reviews) if (!validReviews.includes(m)) results.set(m.mutationId, rejected(m, 'not_found'));
  await insertReviews(tx, scope, validReviews, results);
  return results;
}

const isStatementError = (error: unknown) =>
  error instanceof Prisma.PrismaClientKnownRequestError ||
  error instanceof Prisma.PrismaClientUnknownRequestError;

/**
 * The fast path applies the whole group inside one savepoint. If a statement
 * fails (a constraint the checks above did not foresee), the group is rolled
 * back and every mutation is retried alone in its own savepoint, so one bad
 * mutation is rejected as `invalid` instead of blocking the device's outbox
 * forever.
 */
async function applyIsolated(tx: Tx, scope: PushScope, mutations: readonly Mutation[]): Promise<Results> {
  if (mutations.length === 0) return new Map();
  await tx.$executeRaw`savepoint push_group`;
  try {
    const results = await applyGroup(tx, scope, mutations);
    await tx.$executeRaw`release savepoint push_group`;
    return results;
  } catch (error) {
    if (!isStatementError(error)) throw error;
    await tx.$executeRaw`rollback to savepoint push_group`;
  }
  const results: Results = new Map();
  for (const m of mutations) {
    await tx.$executeRaw`savepoint push_one`;
    try {
      for (const [id, result] of await applyGroup(tx, scope, [m])) results.set(id, result);
      await tx.$executeRaw`release savepoint push_one`;
    } catch (error) {
      if (!isStatementError(error)) throw error;
      await tx.$executeRaw`rollback to savepoint push_one`;
      log('warn', {
        event: 'sync.push.mutation_failed',
        errorName: m.type,
        errorCode: error instanceof Prisma.PrismaClientKnownRequestError ? error.code : 'unknown',
      });
      results.set(m.mutationId, rejected(m, 'invalid'));
    }
  }
  return results;
}

/**
 * `POST /sync/push` (ADR-0008, US-05). One transaction; stored results make
 * retries safe, also when the previous answer was lost after COMMIT.
 */
export async function pushMutations(tx: Tx, ctx: AuthContext, request: PushRequest): Promise<PushResponse> {
  const member = await authorize(tx, ctx, request.campId, 'sync.push');
  const scope: PushScope = { ctx, member, campId: request.campId, deviceId: request.deviceId };

  const unique = [...new Map(request.mutations.map((m) => [m.mutationId, m])).values()];
  const stored = await tx.appliedMutation.findMany({
    where: { mutationId: { in: unique.map((m) => m.mutationId) } },
    select: { mutationId: true, result: true },
  });
  const camp = await tx.camp.findUniqueOrThrow({ where: { id: request.campId }, select: { closedAt: true } });

  const results: Results = new Map(stored.map((row) => [row.mutationId, MutationResult.parse(row.result)]));
  const now = Date.now();
  const accepted: Mutation[] = [];
  for (const m of unique) {
    if (results.has(m.mutationId)) continue;
    const code = precheck(m, scope, camp.closedAt !== null, now);
    if (code) results.set(m.mutationId, rejected(m, code));
    else accepted.push(m);
  }
  for (const [id, result] of await applyIsolated(tx, scope, accepted)) results.set(id, result);

  const fresh = unique.filter((m) => !stored.some((row) => row.mutationId === m.mutationId));
  await tx.appliedMutation.createMany({
    data: fresh.map((m) => ({
      mutationId: m.mutationId,
      campId: request.campId,
      userId: ctx.userId,
      deviceId: request.deviceId,
      // A MutationResult is plain JSON (strings, numbers, nested objects of the contract).
      result: results.get(m.mutationId) as Prisma.InputJsonObject,
    })),
    skipDuplicates: true,
  });

  return {
    results: unique.map((m) => {
      const result = results.get(m.mutationId);
      if (!result) throw new Error('every mutation has a result');
      return result;
    }),
    serverTime: new Date(now).toISOString(),
  };
}
