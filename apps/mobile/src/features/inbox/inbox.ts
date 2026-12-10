import {
  DeclarationPayload,
  QuestionnairePayload,
  type ParentMedicine,
  type ReviewOutcome,
} from '@zdravka/contracts';
import { declarationDateError, declarationOpen } from '@zdravka/domain';
import { czPlural } from '../../ui/format';
import type { ChildForm } from '../children/child-form';
import type { PlanForm } from '../children/plan-form';

export type SubmissionKind = 'questionnaire' | 'declaration' | 'update';
export type InboxState = 'unread' | ReviewOutcome;
export type InboxFilter = 'unread' | 'all' | 'flagged';
export type DeclarationCheck = 'valid' | 'too_early' | 'too_late';

export type SubmissionInput = {
  id: string;
  childId: string;
  kind: SubmissionKind;
  payload: string;
  declarationDate: string | null;
  submittedAt: string;
};
export type ReviewInput = { submissionId: string; outcome: ReviewOutcome; recordedAt: string };
export type ChildInfo = { id: string; firstName: string; lastName: string; groupName: string | null };

export type InboxItem = {
  id: string;
  childId: string;
  childName: string;
  groupName: string | null;
  kind: SubmissionKind;
  submittedAt: string;
  state: InboxState;
  /** Declarations only: the date rule from `packages/domain`. */
  declaration: { check: DeclarationCheck; date: string; signer: string } | null;
  /** The earlier submission of the same kind for the same child that this one replaces. */
  replacesAt: string | null;
};

export const KIND_LABEL: Record<SubmissionKind, string> = {
  questionnaire: 'Zdravotní dotazník',
  declaration: 'Prohlášení o bezinfekčnosti',
  update: 'Změna údajů',
};

/** The latest review decides the state; reviews are append-only (US-15). */
export function latestReviews(reviews: readonly ReviewInput[]): Map<string, ReviewInput> {
  const latest = new Map<string, ReviewInput>();
  for (const review of reviews) {
    const current = latest.get(review.submissionId);
    if (!current || review.recordedAt > current.recordedAt) latest.set(review.submissionId, review);
  }
  return latest;
}

export function parsePayload(kind: SubmissionKind, payload: string) {
  let json: unknown;
  try {
    json = JSON.parse(payload);
  } catch {
    return null;
  }
  if (kind === 'declaration') {
    const parsed = DeclarationPayload.safeParse(json);
    return parsed.success ? ({ kind, payload: parsed.data } as const) : null;
  }
  const parsed = QuestionnairePayload.safeParse(json);
  return parsed.success ? ({ kind, payload: parsed.data } as const) : null;
}

export function declarationCheck(date: string, campStartsOn: string): DeclarationCheck {
  return declarationDateError(date, campStartsOn) ?? 'valid';
}

/** Newest first; children no longer in the camp are left out. */
export function inboxItems(
  submissions: readonly SubmissionInput[],
  reviews: readonly ReviewInput[],
  children: readonly ChildInfo[],
  campStartsOn: string,
): InboxItem[] {
  const byChild = new Map(children.map((child) => [child.id, child]));
  const latest = latestReviews(reviews);
  const sorted = [...submissions].sort((a, b) => b.submittedAt.localeCompare(a.submittedAt));
  return sorted.flatMap((submission) => {
    const child = byChild.get(submission.childId);
    if (!child) return [];
    const parsed = submission.kind === 'declaration' ? parsePayload('declaration', submission.payload) : null;
    const previous = sorted.find(
      (other) =>
        other.childId === submission.childId &&
        other.kind === submission.kind &&
        other.submittedAt < submission.submittedAt,
    );
    return [
      {
        id: submission.id,
        childId: child.id,
        childName: `${child.firstName} ${child.lastName}`,
        groupName: child.groupName,
        kind: submission.kind,
        submittedAt: submission.submittedAt,
        state: latest.get(submission.id)?.outcome ?? 'unread',
        declaration:
          parsed?.kind === 'declaration' && submission.declarationDate
            ? {
                check: declarationCheck(submission.declarationDate, campStartsOn),
                date: submission.declarationDate,
                signer: parsed.payload.signerName,
              }
            : null,
        replacesAt: previous?.submittedAt ?? null,
      },
    ];
  });
}

export function filterItems(items: readonly InboxItem[], filter: InboxFilter): InboxItem[] {
  if (filter === 'unread') return items.filter((item) => item.state === 'unread');
  if (filter === 'flagged') return items.filter((item) => item.state === 'flagged');
  return [...items];
}

/**
 * The tab badge (A11): in the declaration window the children without a
 * valid declaration, otherwise the unread count.
 */
export function inboxBadge(
  items: readonly InboxItem[],
  board: readonly { status: string }[],
  today: string,
  campStartsOn: string,
): { count: number; label: string } {
  if (declarationOpen(today, campStartsOn)) {
    const missing = board.filter((row) => row.status !== 'valid').length;
    return {
      count: missing,
      label: `Došlé, ${czPlural(missing, 'dítě', 'děti', 'dětí')} bez platného prohlášení`,
    };
  }
  const unread = items.filter((item) => item.state === 'unread').length;
  return { count: unread, label: `Došlé, ${czPlural(unread, 'nepřečtená', 'nepřečtené', 'nepřečtených')}` };
}

/**
 * The Došlé tab badge: none at zero, then the count, stopping at *99+*
 * (03 § Badge, mi-M18); the label keeps the exact count.
 */
export function tabBadgeText(count: number): string | null {
  if (count <= 0) return null;
  return count > 99 ? '99+' : String(count);
}

const appendLine = (current: string, addition: string) => {
  const text = addition.trim();
  if (text === '' || current.includes(text)) return current;
  return current.trim() === '' ? text : `${current.trim()}\n${text}`;
};

/**
 * *Převzít* a questionnaire (A11): the child editor opens with the parent's
 * answers merged in; nothing is saved until the medic confirms.
 */
export function questionnairePrefill(form: ChildForm, answers: QuestionnairePayload): ChildForm {
  return {
    ...form,
    guardianName: answers.guardian.name,
    guardianPhone: answers.guardian.phone,
    insurerCode: answers.insurerCode,
    allergies: appendLine(form.allergies, answers.allergies),
    chronicConditions: appendLine(form.chronicConditions, answers.conditions),
  };
}

export function medicinePrefill(medicine: ParentMedicine): Partial<PlanForm> {
  return {
    drugName: medicine.name,
    doseText: medicine.dose,
    asNeeded: medicine.asNeeded,
    scheduleTimes: medicine.times,
    instructions: medicine.notes ?? '',
  };
}
