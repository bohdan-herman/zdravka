import { afterEach, describe, expect, it, vi } from 'vitest';
import { ReportError, fetchReport } from './report-api.ts';

const TOKEN = 'e2eTokenAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAA';

function answer(status: number, body: unknown) {
  vi.stubGlobal('fetch', () => Promise.resolve(new Response(JSON.stringify(body), { status })));
}

async function failureOfCall() {
  try {
    await fetchReport(TOKEN, '2015-05-03');
  } catch (error) {
    if (error instanceof ReportError) return { failure: error.failure, attemptsLeft: error.attemptsLeft };
  }
  return null;
}

afterEach(() => {
  vi.unstubAllGlobals();
});

describe('report gate answers (H-2, mi-W17)', () => {
  it('passes on the attempts left', async () => {
    answer(403, { error: { code: 'birth_date_mismatch', message: 'x', attemptsLeft: 2, requestId: 'r' } });
    expect(await failureOfCall()).toEqual({ failure: 'wrong_date', attemptsLeft: 2 });
  });

  it('shows the lock after the last wrong date and when the server reports it', async () => {
    answer(403, { error: { code: 'birth_date_mismatch', message: 'x', attemptsLeft: 0 } });
    expect(await failureOfCall()).toEqual({ failure: 'locked', attemptsLeft: null });
    answer(403, { error: { code: 'report_locked', message: 'x' } });
    expect(await failureOfCall()).toEqual({ failure: 'locked', attemptsLeft: null });
  });

  it('is not fooled by an error body it does not know', async () => {
    answer(403, { error: { code: 'forbidden', message: 'x', extra: true } });
    expect(await failureOfCall()).toEqual({ failure: 'not_published', attemptsLeft: null });
  });
});
