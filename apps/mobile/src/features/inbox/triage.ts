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

/** `failed`: the write threw; the review stays staged until a retry (design N-6). */
export type StagedReview = { outcome: ReviewOutcome; settled: boolean; failed: boolean };

/** The handle behind the undo toast. `undo` is false once the review is written (design N-2). */
export type StagedHandle = { undo: () => boolean; hold: (held: boolean) => void };

type Entry = StagedReview & {
  write: () => void;
  stagedAt: number;
  windowMs: number;
  /** Set while the undo toast is touched: the write waits with it (design N-2). */
  heldAt: number | undefined;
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
    [...entries].map(([id, entry]) => [
      id,
      { outcome: entry.outcome, settled: entry.settled, failed: entry.failed },
    ]),
  );
  for (const listener of listeners) listener();
}

/**
 * Writes one staged review. The entry is removed only after the write
 * succeeds; a throwing write (database closed after a purge or sign-out)
 * keeps it staged and marked failed instead of losing the triage inside a
 * timer (design N-6). Returns whether the review is written.
 */
function commit(submissionId: string): boolean {
  const entry = entries.get(submissionId);
  if (!entry) return true;
  stop(entry);
  try {
    entry.write();
  } catch {
    entry.failed = true;
    entry.settled = true;
    entry.heldAt = undefined;
    emit();
    return false;
  }
  if (entries.get(submissionId) === entry) entries.delete(submissionId);
  emit();
  return true;
}

function scheduleCommit(submissionId: string, entry: Entry) {
  clearTimeout(entry.commitTimer);
  if (entry.heldAt !== undefined || entry.failed) return;
  entry.commitTimer = setTimeout(
    () => commit(submissionId),
    Math.max(0, entry.stagedAt + entry.windowMs - Date.now()),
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
 * Returns the undo, which reports false once the review is written, and the
 * hold the toast calls while it is touched, so the write pauses with the
 * toast (design N-2).
 */
export function stageReview(
  db: LocalDb,
  campId: string,
  submissionId: string,
  outcome: ReviewOutcome,
): StagedHandle {
  watchAppState();
  const previous = entries.get(submissionId);
  if (previous) stop(previous);
  const entry: Entry = {
    outcome,
    settled: false,
    failed: false,
    write: () => appendReview(db, campId, submissionId, outcome),
    stagedAt: Date.now(),
    windowMs: UNDO_TOAST_MS,
    heldAt: undefined,
    settleTimer: undefined,
    commitTimer: undefined,
  };
  entries.set(submissionId, entry);
  entry.settleTimer = setTimeout(() => {
    if (entries.get(submissionId) !== entry) return;
    entry.settled = true;
    emit();
  }, TRIAGE_SETTLE_MS);
  scheduleCommit(submissionId, entry);
  void AccessibilityInfo.isScreenReaderEnabled().then((screenReader) => {
    if (screenReader && entries.get(submissionId) === entry) {
      entry.windowMs = UNDO_TOAST_MS * SCREEN_READER_FACTOR;
      scheduleCommit(submissionId, entry);
    }
  });
  emit();
  // A failed review was never written, so it can still be undone.
  const current = () => entries.get(submissionId) === entry;
  return {
    undo: () => {
      if (!current()) return false;
      stop(entry);
      entries.delete(submissionId);
      emit();
      return true;
    },
    hold: (held) => {
      if (!current()) return;
      if (held && entry.heldAt === undefined) {
        entry.heldAt = Date.now();
        scheduleCommit(submissionId, entry);
      } else if (!held && entry.heldAt !== undefined) {
        entry.stagedAt += Date.now() - entry.heldAt;
        entry.heldAt = undefined;
        scheduleCommit(submissionId, entry);
      }
    },
  };
}

/** Writes every staged review now, failed ones included. Returns whether all were written. */
export function flushStagedReviews(): boolean {
  let ok = true;
  for (const submissionId of [...entries.keys()]) ok = commit(submissionId) && ok;
  return ok;
}

/** A late *Zpět*, after the review is already written (design N-2). */
export const ALREADY_WRITTEN = 'Už zapsáno';

/** The undo toast's action: *Zpět* while staged, *Už zapsáno* once written (03 § Toast). */
export function undoAction(
  handle: StagedHandle,
  feedback: { undone: () => void; late: () => void },
): { label: string; onPress: () => void; onHold: (held: boolean) => void } {
  return {
    label: 'Zpět',
    onHold: handle.hold,
    onPress: () => {
      if (handle.undo()) feedback.undone();
      else feedback.late();
    },
  };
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
  return items.filter((item) => {
    const review = staged.get(item.id);
    // A failed write keeps its row in view until the retry (design N-6).
    return item.state === 'unread' || review?.settled === false || review?.failed === true;
  });
}
