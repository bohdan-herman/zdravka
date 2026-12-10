import { DiaryEntryInput } from '@zdravka/contracts';
import { FOLLOW_UP_DAYS, type FollowUpCheck } from '@zdravka/domain';

export type Finding = 'ok' | 'redness' | 'fever' | 'other';

export const FINDINGS: readonly { value: Finding; label: string }[] = [
  { value: 'ok', label: 'V pořádku' },
  { value: 'redness', label: 'Zarudnutí' },
  { value: 'fever', label: 'Horečka' },
  { value: 'other', label: 'Jiné' },
];

export const checkLabel = (check: FollowUpCheck) => `kontrola den ${FOLLOW_UP_DAYS[check]}`;

/** A note is required unless the bite is fine (A6). */
export const findingNoteRequired = (finding: Finding) => finding !== 'ok';

/** Redness or fever: tell the parents (Act 258/2000 Sb. § 11, A6). */
export const informParents = (finding: Finding) => finding === 'redness' || finding === 'fever';

/** The `follow_up` entry for a check; it points at the first entry of the tick's chain. */
export function buildFollowUp(input: {
  id: string;
  campId: string;
  childId: string;
  tickId: string;
  check: FollowUpCheck;
  finding: Finding;
  note: string;
  now: Date;
}): DiaryEntryInput {
  const label = FINDINGS.find((f) => f.value === input.finding)?.label ?? '';
  const note = input.note.trim();
  return DiaryEntryInput.parse({
    id: input.id,
    campId: input.campId,
    childId: input.childId,
    kind: 'follow_up',
    occurredAt: input.now.toISOString(),
    recordedAt: input.now.toISOString(),
    summary: `Kontrola klíštěte · den ${FOLLOW_UP_DAYS[input.check]} · ${label}`,
    details: note === '' ? null : note,
    supersedesId: null,
    parentVisible: true,
    followUpOfId: input.tickId,
    data: { check: input.check, finding: input.finding },
  });
}
