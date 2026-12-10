import { z } from 'zod';

/**
 * The client's reading of an `/api/v1` error body (mi-W17). The server keeps
 * the strict `ApiErrorBody`; here unknown fields (a future `requestId`) and
 * unknown codes must not turn a known answer into "something went wrong", so
 * the schema is loose and callers branch on the HTTP status first.
 */
const LooseErrorBody = z.object({
  error: z.object({
    code: z.string().max(64),
    attemptsLeft: z.number().int().min(0).optional(),
  }),
});

export type ErrorInfo = { code: string | null; attemptsLeft: number | null };

export function errorInfo(body: unknown): ErrorInfo {
  const parsed = LooseErrorBody.safeParse(body);
  return parsed.success
    ? { code: parsed.data.error.code, attemptsLeft: parsed.data.error.attemptsLeft ?? null }
    : { code: null, attemptsLeft: null };
}

export async function readError(response: Response): Promise<ErrorInfo> {
  return errorInfo(await response.json().catch(() => null));
}
