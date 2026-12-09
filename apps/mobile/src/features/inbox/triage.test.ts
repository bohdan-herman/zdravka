import { afterEach, beforeEach, describe, expect, it, jest } from '@jest/globals';
import { AccessibilityInfo } from 'react-native';
import type { LocalDb } from '../../local-db/open-database';
import { appendReview } from './inbox-repo';
import { flushStagedReviews, stageReview, TRIAGE_SETTLE_MS } from './triage';

jest.mock('./inbox-repo', () => ({ appendReview: jest.fn() }));

const db = {} as LocalDb;
const flushPromises = () => Promise.resolve();

describe('inbox triage with undo (04 § C, design MJ-9)', () => {
  beforeEach(() => {
    jest.useFakeTimers();
    jest.mocked(appendReview).mockClear();
    jest.spyOn(AccessibilityInfo, 'isScreenReaderEnabled').mockResolvedValue(false);
  });
  afterEach(() => {
    flushStagedReviews();
    jest.useRealTimers();
  });

  it('writes the review when the 5 s undo window ends', async () => {
    stageReview(db, 'k1', 's1', 'accepted');
    await flushPromises();
    jest.advanceTimersByTime(4_999);
    expect(appendReview).not.toHaveBeenCalled();
    jest.advanceTimersByTime(1);
    expect(appendReview).toHaveBeenCalledWith(expect.anything(), 'k1', 's1', 'accepted');
  });

  it('writes nothing after Zpět, so the item is unread again', async () => {
    const undo = stageReview(db, 'k1', 's2', 'flagged');
    await flushPromises();
    jest.advanceTimersByTime(TRIAGE_SETTLE_MS);
    undo();
    jest.advanceTimersByTime(10_000);
    expect(appendReview).not.toHaveBeenCalled();
  });

  it('gives a screen-reader user three times as long', async () => {
    jest.spyOn(AccessibilityInfo, 'isScreenReaderEnabled').mockResolvedValue(true);
    stageReview(db, 'k1', 's3', 'dismissed');
    await flushPromises();
    jest.advanceTimersByTime(14_999);
    expect(appendReview).not.toHaveBeenCalled();
    jest.advanceTimersByTime(1);
    expect(appendReview).toHaveBeenCalledTimes(1);
  });

  it('writes everything at once when flushed (the app leaves the foreground)', () => {
    stageReview(db, 'k1', 's4', 'accepted');
    stageReview(db, 'k1', 's5', 'flagged');
    flushStagedReviews();
    expect(appendReview).toHaveBeenCalledTimes(2);
  });

  it('keeps only the last outcome when an item is triaged twice in the window', () => {
    stageReview(db, 'k1', 's6', 'accepted');
    stageReview(db, 'k1', 's6', 'flagged');
    flushStagedReviews();
    expect(appendReview).toHaveBeenCalledTimes(1);
    expect(appendReview).toHaveBeenCalledWith(expect.anything(), 'k1', 's6', 'flagged');
  });
});
