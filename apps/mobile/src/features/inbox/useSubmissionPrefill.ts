import { eq } from 'drizzle-orm';
import { useLiveQuery } from 'drizzle-orm/expo-sqlite';
import { useDatabase } from '../../local-db/database-context';
import { parentSubmissions } from '../../local-db/schema';
import type { ChildForm } from '../children/child-form';
import type { PlanForm } from '../children/plan-form';
import { medicinePrefill, parsePayload, questionnairePrefill } from './inbox';

/** The questionnaire behind `?fromSubmission=…`, or null; `loaded` waits for the local read. */
function useQuestionnaire(submissionId: string | undefined) {
  const { database } = useDatabase();
  const rows = useLiveQuery(
    database.db
      .select()
      .from(parentSubmissions)
      .where(eq(parentSubmissions.id, submissionId ?? '')),
    [submissionId],
  );
  const row = rows.data[0];
  const parsed = row ? parsePayload(row.kind, row.payload) : null;
  return {
    loaded: submissionId === undefined || rows.updatedAt !== undefined,
    answers: parsed?.kind === 'declaration' ? null : (parsed?.payload ?? null),
  };
}

export function useChildPrefill(submissionId: string | undefined) {
  const { loaded, answers } = useQuestionnaire(submissionId);
  return {
    loaded,
    prefill: answers ? (form: ChildForm) => questionnairePrefill(form, answers) : undefined,
  };
}

export function usePlanPrefill(submissionId: string | undefined, medicineIndex: string | undefined) {
  const { loaded, answers } = useQuestionnaire(submissionId);
  const medicine = answers?.medicines[Number(medicineIndex)];
  return { loaded, prefill: medicine ? (medicinePrefill(medicine) satisfies Partial<PlanForm>) : undefined };
}
