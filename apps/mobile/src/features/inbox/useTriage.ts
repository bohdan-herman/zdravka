import type { ReviewOutcome } from '@zdravka/contracts';
import { useCallback } from 'react';
import type { LocalCamp } from '../../local-db/camps-repo';
import { useDatabase } from '../../local-db/database-context';
import { haptic } from '../../ui/haptics';
import { useToast } from '../../ui/Toast';
import type { InboxItem } from './inbox';
import { ALREADY_WRITTEN, stageReview, triageToast, undoAction } from './triage';

type Item = Pick<InboxItem, 'id' | 'kind' | 'childId'>;

/** Where *Převzít* leads: a questionnaire opens the child editor prefilled (A11 success). */
export function acceptTarget(item: Item) {
  return item.kind === 'declaration'
    ? null
    : ({ pathname: '/children/edit', params: { childId: item.childId, fromSubmission: item.id } } as const);
}

export type TriageResult = { editor: NonNullable<ReturnType<typeof acceptTarget>> } | { editor: null };

/**
 * One triage action (04 § C). Accepting a questionnaire stages nothing: the
 * editor writes the accept with its save and nothing when it closes unchanged,
 * because the undo toast would sit under the editor modal (design N-3). Every
 * other outcome is staged with the undo toast, which pauses the write while
 * touched and answers a late *Zpět* with *Už zapsáno* (design N-2).
 */
export function useTriage(camp: LocalCamp) {
  const { database } = useDatabase();
  const toast = useToast();
  return useCallback(
    (item: Item, childName: string, outcome: ReviewOutcome): TriageResult => {
      const editor = outcome === 'accepted' ? acceptTarget(item) : null;
      if (editor) return { editor };
      const handle = stageReview(database.db, camp.id, item.id, outcome);
      toast.show(
        triageToast(outcome, childName),
        undoAction(handle, {
          undone: () => haptic('undo'),
          late: () => toast.show(ALREADY_WRITTEN),
        }),
      );
      return { editor: null };
    },
    [camp.id, database.db, toast],
  );
}
