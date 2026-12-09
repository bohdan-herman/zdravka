import type { Mutation } from '@zdravka/contracts';
import type { Tx } from '../db/request-context.ts';

/**
 * Rows of this camp that mutations in a push refer to, loaded in ONE query
 * (spike A: every round trip costs ≈ 25 ms on the preview). Plans, doses
 * and diary entries map to their child, so a record that refers to one of
 * them must name the same child (QA-API-1/2/3).
 */
export type References = {
  children: Set<string>;
  plans: Map<string, string>;
  doses: Map<string, string>;
  diary: Map<string, string>;
  submissions: Set<string>;
};

function referencedIds(mutations: readonly Mutation[]) {
  const children = new Set<string>();
  const plans = new Set<string>();
  const doses = new Set<string>();
  const diary = new Set<string>();
  const submissions = new Set<string>();
  for (const m of mutations) {
    switch (m.type) {
      case 'child.upsert':
        break;
      case 'plan.upsert':
        children.add(m.plan.childId);
        break;
      case 'dose.record':
        plans.add(m.dose.planId);
        break;
      case 'diary.append': {
        const entry = m.entry;
        children.add(entry.childId);
        if (entry.supersedesId) diary.add(entry.supersedesId);
        if (entry.kind === 'follow_up') diary.add(entry.followUpOfId);
        if (entry.kind === 'dose_review') doses.add(entry.resolvesDoseEventId);
        if (entry.kind === 'prn_medication') plans.add(entry.data.planId);
        break;
      }
      case 'review.append':
        submissions.add(m.review.submissionId);
        break;
    }
  }
  return {
    children: [...children],
    plans: [...plans],
    doses: [...doses],
    diary: [...diary],
    submissions: [...submissions],
  };
}

export async function loadReferences(
  tx: Tx,
  campId: string,
  mutations: readonly Mutation[],
): Promise<References> {
  const ids = referencedIds(mutations);
  const refs: References = {
    children: new Set(),
    plans: new Map(),
    doses: new Map(),
    diary: new Map(),
    submissions: new Set(),
  };
  const total =
    ids.children.length + ids.plans.length + ids.doses.length + ids.diary.length + ids.submissions.length;
  if (total === 0) return refs;

  const rows = await tx.$queryRaw<
    { kind: 'child' | 'plan' | 'dose' | 'diary' | 'submission'; id: string; child_id: string }[]
  >`
    select 'child' as kind, id::text, id::text as child_id from public.children
     where camp_id = ${campId}::uuid and id = any(${ids.children}::uuid[])
    union all
    select 'plan', id::text, child_id::text from public.medication_plans
     where camp_id = ${campId}::uuid and id = any(${ids.plans}::uuid[])
    union all
    select 'dose', id::text, child_id::text from public.dose_events
     where camp_id = ${campId}::uuid and id = any(${ids.doses}::uuid[])
    union all
    select 'diary', id::text, child_id::text from public.diary_entries
     where camp_id = ${campId}::uuid and id = any(${ids.diary}::uuid[])
    union all
    select 'submission', id::text, child_id::text from public.parent_submissions
     where camp_id = ${campId}::uuid and id = any(${ids.submissions}::uuid[])`;

  for (const row of rows) {
    if (row.kind === 'child') refs.children.add(row.id);
    else if (row.kind === 'plan') refs.plans.set(row.id, row.child_id);
    else if (row.kind === 'dose') refs.doses.set(row.id, row.child_id);
    else if (row.kind === 'submission') refs.submissions.add(row.id);
    else refs.diary.set(row.id, row.child_id);
  }
  return refs;
}
