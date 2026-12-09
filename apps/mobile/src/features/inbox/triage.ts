import type { ReviewOutcome } from '@zdravka/contracts';
import { theme } from '@zdravka/tokens/native';
import { useSyncExternalStore } from 'react';
import { AccessibilityInfo, AppState } from 'react-native';
import type { LocalDb } from '../../local-db/open-database';
import { filterItems, type InboxFilter, type InboxItem } from './inbox';
import { STATE_WORD } from './inbox-format';
import { appendReview } from './inbox-repo';

/** The triaged row stays in *Nepřečtené* this long, showing its new state (04 § A11 Success). */
export const TRIAGE_SETTLE_MS = 1_000;
/** The undo toast's length (03 § Toast); the review is written when it ends. */
const UNDO_TOAST_MS = theme.duration.undo;
/** A screen reader needs longer to reach *Zpět*; the toast stays three times as long. */
const SCREEN_READER_FACTOR = 3;

export type StagedReview = { outcome: ReviewOutcome; settled: boolean };

type Entry = StagedReview & {
  write: () => void;
  stagedAt: number;
  settleTimer: ReturnType<typeof setTimeout> | undefined;
  commitTimer: ReturnType<typeof setTimeout> | undefined;
};

function stop(entry: Entry) {
  clearTimeout(entry.settleTimer);
  clearTimeout(entry.commitTimer);
}

const entries = new Map<string, Entry>();
const listeners = new Set<() => void>();
let snapshot: ReadonlyMap<string, StagedReview> = new Map();
let appStateWatched = false;

function emit() {
  snapshot = new Map(
    [...entries].map(([id, entry]) => [id, { outcome: entry.outcome, settled: entry.settled }]),
  );
  for (const listener of listeners) listener();
}

function commit(submissionId: string) {
  const entry = entries.get(submissionId);
  if (!entry) return;
  stop(entry);
  entries.delete(submissionId);
  entry.write();
  emit();
}

function scheduleCommit(submissionId: string, entry: Entry, windowMs: number) {
  clearTimeout(entry.commitTimer);
  entry.commitTimer = setTimeout(
    () => commit(submissionId),
    Math.max(0, entry.stagedAt + windowMs - Date.now()),
  );
}

/** Leaving the app commits everything at once, so a closed app does not lose a triage. */
function watchAppState() {
  if (appStateWatched) return;
  appStateWatched = true;
  AppState.addEventListener('change', (state) => {
    if (state !== 'active') flushStagedReviews();
  });
}

/**
 * Triage with undo (04 § C, MJ-9): the review is written when the undo toast
 * ends, not before, so *Zpět* leaves no record and the item is simply unread
 * again. Reviews only ever append (`review_outcome` has no "unread"), so a
 * reversing review could not bring an unread item back. The write is the
 * usual append-only row + outbox item in one transaction (inbox-repo).
 * Returns the undo; it does nothing once the review is written.
 */
export function stageReview(
  db: LocalDb,
  campId: string,
  submissionId: string,
  outcome: ReviewOutcome,
): () => void {
  watchAppState();
  const previous = entries.get(submissionId);
  if (previous) stop(previous);
  const entry: Entry = {
    outcome,
    settled: false,
    write: () => appendReview(db, campId, submissionId, outcome),
    stagedAt: Date.now(),
    settleTimer: undefined,
    commitTimer: undefined,
  };
  entries.set(submissionId, entry);
  entry.settleTimer = setTimeout(() => {
    if (entries.get(submissionId) !== entry) return;
    entry.settled = true;
    emit();
  }, TRIAGE_SETTLE_MS);
  scheduleCommit(submissionId, entry, UNDO_TOAST_MS);
  void AccessibilityInfo.isScreenReaderEnabled().then((screenReader) => {
    if (screenReader && entries.get(submissionId) === entry) {
      scheduleCommit(submissionId, entry, UNDO_TOAST_MS * SCREEN_READER_FACTOR);
    }
  });
  emit();
  return () => {
    if (entries.get(submissionId) !== entry) return;
    stop(entry);
    entries.delete(submissionId);
    emit();
  };
}

/** Writes every staged review now. */
export function flushStagedReviews(): void {
  for (const submissionId of [...entries.keys()]) commit(submissionId);
}

function subscribe(listener: () => void) {
  listeners.add(listener);
  return () => listeners.delete(listener);
}

/** Staged reviews by submission id, live. */
export function useStagedReviews(): ReadonlyMap<string, StagedReview> {
  return useSyncExternalStore(subscribe, () => snapshot);
}

/** *Převzato · Tomáš Novák [Zpět]* (04 § C, MJ-9). */
export function triageToast(outcome: ReviewOutcome, childName: string): string {
  return `${STATE_WORD[outcome]} · ${childName}`;
}

/** A staged review shows at once, before it is written. */
export function withStaged(
  items: readonly InboxItem[],
  staged: ReadonlyMap<string, StagedReview>,
): InboxItem[] {
  return items.map((item) => {
    const review = staged.get(item.id);
    return review ? { ...item, state: review.outcome } : item;
  });
}

/** A just-triaged row stays in *Nepřečtené* for 1 s with its new state (04 § A11 Success). */
export function visibleItems(
  items: readonly InboxItem[],
  filter: InboxFilter,
  staged: ReadonlyMap<string, StagedReview>,
): InboxItem[] {
  if (filter !== 'unread') return filterItems(items, filter);
  return items.filter((item) => item.state === 'unread' || staged.get(item.id)?.settled === false);
}
