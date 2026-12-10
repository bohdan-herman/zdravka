import { afterEach, beforeEach, describe, expect, it, jest } from '@jest/globals';
import { act, renderHook } from '@testing-library/react-native';
import { AccessibilityInfo } from 'react-native';
import type { LocalDb } from '../../local-db/open-database';
import { appendReview } from './inbox-repo';
import {
  ALREADY_WRITTEN,
  flushStagedReviews,
  stageReview,
  TRIAGE_SETTLE_MS,
  undoAction,
  useStagedReviews,
} from './triage';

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
    const { undo } = stageReview(db, 'k1', 's2', 'flagged');
    await flushPromises();
    jest.advanceTimersByTime(TRIAGE_SETTLE_MS);
    expect(undo()).toBe(true);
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

  it('pauses the write while the toast is touched (design N-2)', async () => {
    const { hold } = stageReview(db, 'k1', 's7', 'accepted');
    await flushPromises();
    jest.advanceTimersByTime(4_000);
    hold(true);
    jest.advanceTimersByTime(10_000);
    expect(appendReview).not.toHaveBeenCalled();
    hold(false);
    jest.advanceTimersByTime(999);
    expect(appendReview).not.toHaveBeenCalled();
    jest.advanceTimersByTime(1);
    expect(appendReview).toHaveBeenCalledTimes(1);
  });

  it('answers a late Zpět with Už zapsáno instead of silently doing nothing (design N-2)', async () => {
    const handle = stageReview(db, 'k1', 's8', 'flagged');
    await flushPromises();
    jest.advanceTimersByTime(5_000);
    expect(appendReview).toHaveBeenCalledTimes(1);
    const undone = jest.fn();
    const late = jest.fn();
    undoAction(handle, { undone, late }).onPress();
    expect(late).toHaveBeenCalledTimes(1);
    expect(undone).not.toHaveBeenCalled();
    expect(ALREADY_WRITTEN).toBe('Už zapsáno');
  });

  it('keeps a review whose write throws, marks it failed and retries on flush (design N-6)', async () => {
    jest.mocked(appendReview).mockImplementationOnce(() => {
      throw new Error('database closed');
    });
    const { result } = await renderHook(() => useStagedReviews());
    await act(async () => {
      stageReview(db, 'k1', 's9', 'dismissed');
      await flushPromises();
    });
    await act(() => {
      expect(() => jest.advanceTimersByTime(5_000)).not.toThrow();
    });
    expect(result.current.get('s9')).toEqual({ outcome: 'dismissed', settled: true, failed: true });
    let flushed = false;
    await act(() => {
      flushed = flushStagedReviews();
    });
    expect(flushed).toBe(true);
    expect(appendReview).toHaveBeenCalledTimes(2);
    expect(result.current.has('s9')).toBe(false);
  });
});
