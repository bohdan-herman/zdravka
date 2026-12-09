import {
  ApiErrorBody,
  PARENT_LINK_SCHEME,
  ParentReportResponse,
  type ParentReportResponse as Report,
} from '@zdravka/contracts';

/** B3 states a report request can end in (nothing about the child on failure). */
export type ReportFailure =
  'invalid_link' | 'gone' | 'not_published' | 'wrong_date' | 'rate_limited' | 'offline' | 'server';

export class ReportError extends Error {
  override readonly name = 'ReportError';
  constructor(readonly failure: ReportFailure) {
    super(failure);
  }
}

export function failureOf(status: number, code: string | null): ReportFailure {
  if (status === 401) return 'invalid_link';
  if (status === 410) return 'gone';
  if (status === 429) return 'rate_limited';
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
    const body = ApiErrorBody.safeParse(await response.json().catch(() => null));
    throw new ReportError(failureOf(response.status, body.success ? body.data.error.code : null));
  }
  const parsed = ParentReportResponse.safeParse(await response.json());
  if (!parsed.success) throw new ReportError('server');
  return parsed.data;
}
