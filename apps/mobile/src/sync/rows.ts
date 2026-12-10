import type {
  ChildDocumentRow,
  ChildDto,
  ChildInput,
  DiaryEntryRow,
  DoseEventRow,
  MemberRow,
  ParentLinkRow,
  ParentSubmissionRow,
  PlanDto,
  PlanInput,
  SubmissionReviewRow,
} from '@zdravka/contracts';
import type {
  childDocuments,
  children,
  diaryEntries,
  doseEvents,
  medicationPlans,
  members,
  parentLinks,
  parentSubmissions,
  submissionReviews,
} from '../local-db/schema';

/** Contract DTOs → local rows (lists and JSON become text). */
export function childValues(
  child: ChildDto | (ChildInput & { version: number }),
): typeof children.$inferInsert {
  return { ...child };
}

export function planValues(
  plan: PlanDto | (PlanInput & { version: number }),
): typeof medicationPlans.$inferInsert {
  return { ...plan, scheduleTimes: JSON.stringify(plan.scheduleTimes) };
}

export function memberValues(member: MemberRow): typeof members.$inferInsert {
  return { ...member };
}

export function doseValues(dose: DoseEventRow): typeof doseEvents.$inferInsert {
  return { ...dose };
}

export function parentLinkValues(link: ParentLinkRow): typeof parentLinks.$inferInsert {
  return { ...link };
}

export function submissionValues(submission: ParentSubmissionRow): typeof parentSubmissions.$inferInsert {
  return { ...submission, payload: JSON.stringify(submission.payload) };
}

export function reviewValues(review: SubmissionReviewRow): typeof submissionReviews.$inferInsert {
  return { ...review };
}

export function documentValues(document: ChildDocumentRow): typeof childDocuments.$inferInsert {
  return { ...document };
}

export function diaryValues(entry: DiaryEntryRow): typeof diaryEntries.$inferInsert {
  return { ...entry, data: JSON.stringify(entry.data) };
}
