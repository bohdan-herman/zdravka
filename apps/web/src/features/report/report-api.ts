import {
  PARENT_LINK_SCHEME,
  ParentReportResponse,
  type ParentReportResponse as Report,
} from '@zdravka/contracts';
import { readError } from '../api-error.ts';

/** B3 states a report request can end in (nothing about the child on failure). */
export type ReportFailure =
  'invalid_link' | 'gone' | 'not_published' | 'wrong_date' | 'locked' | 'rate_limited' | 'offline' | 'server';

export class ReportError extends Error {
  override readonly name = 'ReportError';
  constructor(
    readonly failure: ReportFailure,
    /** `wrong_date` only: wrong dates left before the report locks (H-2). */
    readonly attemptsLeft: number | null = null,
  ) {
    super(failure);
  }
}

/** By HTTP status first, then by code (mi-W17); H-2 adds the lock. */
export function failureOf(status: number, code: string | null): ReportFailure {
  if (status === 401) return 'invalid_link';
  if (status === 410) return 'gone';
  if (status === 429) return 'rate_limited';
  if (status >= 500) return 'server';
  if (code === 'report_locked') return 'locked';
  if (code === 'birth_date_mismatch') return 'wrong_date';
  if (status === 403) return 'not_published';
  return 'server';
}

/** `POST /api/v1/parent/report` with the birth date as the second factor (US-19, T-24). */
export async function fetchReport(token: string, birthDate: string): Promise<Report> {
  let response: Response;
  try {
    response = await fetch('/api/v1/parent/report', {
      method: 'POST',
      headers: { authorization: `${PARENT_LINK_SCHEME} ${token}`, 'content-type': 'application/json' },
      body: JSON.stringify({ birthDate }),
      cache: 'no-store',
    });
  } catch {
    throw new ReportError('offline');
  }
  if (!response.ok) {
    const { code, attemptsLeft } = await readError(response);
    const failure = failureOf(response.status, code);
    // The fifth wrong date locks the report: show the lock at once.
    if (failure === 'wrong_date' && attemptsLeft === 0) throw new ReportError('locked');
    throw new ReportError(failure, failure === 'wrong_date' ? attemptsLeft : null);
  }
  const parsed = ParentReportResponse.safeParse(await response.json());
  if (!parsed.success) throw new ReportError('server');
  return parsed.data;
}
