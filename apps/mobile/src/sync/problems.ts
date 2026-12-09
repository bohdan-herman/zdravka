import { Mutation, type RejectCode } from '@zdravka/contracts';
import { eq } from 'drizzle-orm';
import { saveChild, savePlan } from '../features/children/children-repo';
import type { LocalDb } from '../local-db/open-database';
import { children, medicationPlans, syncProblems } from '../local-db/schema';

export type ProblemRow = typeof syncProblems.$inferSelect;

const SUBJECT: Record<Mutation['type'], string> = {
  'child.upsert': 'Úprava dítěte',
  'plan.upsert': 'Úprava léku',
  'dose.record': 'Záznam podání',
  'diary.append': 'Záznam v deníku',
  'review.append': 'Kontrola formuláře od rodičů',
};

const REJECTED: Record<RejectCode, string> = {
  forbidden: 'Na tuto změnu nemáte v táboře oprávnění.',
  not_found: 'Dítě nebo lék, ke kterému záznam patří, v táboře už není.',
  camp_closed: 'Tábor je uzavřený, nové záznamy už nejdou zapsat.',
  invalid: 'Server záznam nepřijal, protože neobsahuje platné údaje.',
  id_taken: 'Server záznam nepřijal, protože koliduje s jiným záznamem.',
};

/** What happened, in words for the medic (04 § A13 *Synchronizace / Problémy*). */
export function describeProblem(problem: Pick<ProblemRow, 'status' | 'code' | 'payload'>): {
  title: string;
  text: string;
  canRetry: boolean;
} {
  const mutation = Mutation.parse(JSON.parse(problem.payload));
  const title = SUBJECT[mutation.type];
  if (problem.status === 'conflict') {
    return {
      title,
      text: 'Mezitím to upravil někdo jiný a platí jeho verze. Vaši úpravu můžete použít znovu.',
      canRetry: mutation.type === 'child.upsert' || mutation.type === 'plan.upsert',
    };
  }
  const code = problem.code as RejectCode | null;
  return { title, text: code ? REJECTED[code] : REJECTED.invalid, canRetry: false };
}

/** *Použít znovu*: the user's edit is queued again on top of the current version. */
export function retryProblem(db: LocalDb, problem: ProblemRow): void {
  const mutation = Mutation.parse(JSON.parse(problem.payload));
  if (mutation.type === 'child.upsert') {
    const current = db
      .select({ version: children.version })
      .from(children)
      .where(eq(children.id, mutation.child.id))
      .get();
    saveChild(db, mutation.child, current?.version ?? null);
  } else if (mutation.type === 'plan.upsert') {
    const current = db
      .select({ version: medicationPlans.version })
      .from(medicationPlans)
      .where(eq(medicationPlans.id, mutation.plan.id))
      .get();
    savePlan(db, mutation.plan, current?.version ?? null);
  } else {
    throw new Error('only edits can be applied again');
  }
  discardProblem(db, problem.mutationId);
}

/** *Zahodit*: the problem leaves the list; the server's state stays. */
export function discardProblem(db: LocalDb, mutationId: string): void {
  db.delete(syncProblems).where(eq(syncProblems.mutationId, mutationId)).run();
}
