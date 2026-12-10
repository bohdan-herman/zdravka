import type { ChildInput, Mutation, MutationResult, PlanInput } from '@zdravka/contracts';
import { CHILD_SELECT, PLAN_SELECT, toChildDto, toPlanDto } from '../children/dto.ts';
import type { Tx } from '../db/request-context.ts';
import { fromIsoDate } from '../shared/dates.ts';
import { applied, rejected, type PushScope } from './scope.ts';

type ChildMutation = Extract<Mutation, { type: 'child.upsert' }>;
type PlanMutation = Extract<Mutation, { type: 'plan.upsert' }>;

const instantOrNull = (value: string | null) => (value === null ? null : new Date(value));

function childColumns(child: ChildInput, scope: PushScope) {
  return {
    firstName: child.firstName,
    lastName: child.lastName,
    birthDate: fromIsoDate(child.birthDate),
    groupName: child.groupName,
    guardianName: child.guardianName,
    guardianPhone: child.guardianPhone,
    insurerCode: child.insurerCode,
    allergies: child.allergies,
    chronicConditions: child.chronicConditions,
    notes: child.notes,
    departedAt: instantOrNull(child.departedAt),
    updatedById: scope.ctx.userId,
  };
}

function planColumns(plan: PlanInput, scope: PushScope) {
  return {
    drugName: plan.drugName,
    doseText: plan.doseText,
    route: plan.route,
    scheduleTimes: [...plan.scheduleTimes].sort(),
    asNeeded: plan.asNeeded,
    startsOn: fromIsoDate(plan.startsOn),
    endsOn: plan.endsOn === null ? null : fromIsoDate(plan.endsOn),
    instructions: plan.instructions,
    discontinuedAt: instantOrNull(plan.discontinuedAt),
    updatedById: scope.ctx.userId,
  };
}

/**
 * Single-writer rows (ADR-0008): a new row is inserted when `baseVersion` is
 * null; an edit updates only `WHERE version = baseVersion`. Zero rows means a
 * stale edit (`conflict`, with the server's row) or an id that is not this
 * camp's (`id_taken` / `not_found`). Each step is one statement.
 */
export async function upsertChild(tx: Tx, scope: PushScope, m: ChildMutation): Promise<MutationResult> {
  const { child } = m;
  const columns = childColumns(child, scope);
  if (m.baseVersion === null) {
    const { count } = await tx.child.createMany({
      data: [{ id: child.id, campId: scope.campId, createdById: scope.ctx.userId, version: 1, ...columns }],
      skipDuplicates: true,
    });
    if (count === 1) return applied(m, 1);
  } else {
    const { count } = await tx.child.updateMany({
      where: { id: child.id, campId: scope.campId, version: m.baseVersion },
      data: { ...columns, version: { increment: 1 } },
    });
    if (count === 1) return applied(m, m.baseVersion + 1);
  }
  const current = await tx.child.findFirst({
    where: { id: child.id, campId: scope.campId },
    select: CHILD_SELECT,
  });
  if (current)
    return {
      mutationId: m.mutationId,
      status: 'conflict',
      current: { entity: 'child', data: toChildDto(current) },
    };
  return rejected(m, m.baseVersion === null ? 'id_taken' : 'not_found');
}

export async function upsertPlan(tx: Tx, scope: PushScope, m: PlanMutation): Promise<MutationResult> {
  const { plan } = m;
  const columns = planColumns(plan, scope);
  if (m.baseVersion === null) {
    const { count } = await tx.medicationPlan.createMany({
      data: [
        {
          id: plan.id,
          campId: scope.campId,
          childId: plan.childId,
          createdById: scope.ctx.userId,
          version: 1,
          ...columns,
        },
      ],
      skipDuplicates: true,
    });
    if (count === 1) return applied(m, 1);
  } else {
    // A plan never moves to another child: childId is part of the match.
    const { count } = await tx.medicationPlan.updateMany({
      where: { id: plan.id, campId: scope.campId, childId: plan.childId, version: m.baseVersion },
      data: { ...columns, version: { increment: 1 } },
    });
    if (count === 1) return applied(m, m.baseVersion + 1);
  }
  const current = await tx.medicationPlan.findFirst({
    where: { id: plan.id, campId: scope.campId },
    select: PLAN_SELECT,
  });
  if (current && current.childId === plan.childId) {
    return {
      mutationId: m.mutationId,
      status: 'conflict',
      current: { entity: 'medication_plan', data: toPlanDto(current) },
    };
  }
  if (current) return rejected(m, 'invalid');
  return rejected(m, m.baseVersion === null ? 'id_taken' : 'not_found');
}
