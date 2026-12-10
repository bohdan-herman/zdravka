import { SubmissionReviewInput, type Mutation, type ReviewOutcome } from '@zdravka/contracts';
import { newId } from '../../lib/ids';
import { currentRecorder } from '../../local-db/me';
import type { LocalDb } from '../../local-db/open-database';
import { submissionReviews } from '../../local-db/schema';
import { enqueue, type Tx } from '../../sync/outbox';

/**
 * Prepares a review of an inbox item (US-15/16) and returns its write: the
 * append-only row plus its outbox item, to run inside the caller's
 * transaction (the child editor saves the child and the accept together,
 * design N-3).
 */
export function reviewWrite(
  db: LocalDb,
  campId: string,
  submissionId: string,
  outcome: ReviewOutcome,
  note: string | null = null,
): (tx: Tx) => void {
  const review = SubmissionReviewInput.parse({
    id: newId(),
    campId,
    submissionId,
    outcome,
    note,
    recordedAt: new Date().toISOString(),
  });
  const me = currentRecorder(db, campId);
  const mutation: Mutation = { type: 'review.append', mutationId: newId(), review };
  return (tx) => {
    tx.insert(submissionReviews)
      .values({
        ...review,
        reviewedById: me.userId,
        reviewedByName: me.name,
        deviceId: me.deviceId,
        receivedAt: null,
      })
      .run();
    enqueue(tx, campId, mutation);
  };
}

/**
 * Reviews an inbox item: an append-only row plus its outbox item in one
 * transaction, so triage works offline.
 */
export function appendReview(
  db: LocalDb,
  campId: string,
  submissionId: string,
  outcome: ReviewOutcome,
  note: string | null = null,
): void {
  db.transaction(reviewWrite(db, campId, submissionId, outcome, note));
}
