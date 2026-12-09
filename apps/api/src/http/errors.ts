import type { ApiErrorBody, ApiErrorCode } from '@zdravka/contracts';
import type { Context, ErrorHandler, NotFoundHandler } from 'hono';
import { HTTPException } from 'hono/http-exception';
import type { ContentfulStatusCode } from 'hono/utils/http-status';
import { isTransactionUnavailable } from '../server/db/errors.ts';
import { log } from './logger.ts';
import type { AppEnv } from './types.ts';

/** Extra fields an error body may carry (`ApiErrorBody`). */
export type ApiErrorExtra = { attemptsLeft?: number };

/** An expected failure with a stable code; the message is safe to show to the client. */
export class ApiError extends Error {
  override readonly name = 'ApiError';
  constructor(
    readonly status: ContentfulStatusCode,
    readonly code: ApiErrorCode,
    message: string,
    readonly extra: ApiErrorExtra = {},
  ) {
    super(message);
  }
}

const CODE_BY_STATUS: Partial<Record<number, ApiErrorCode>> = {
  400: 'bad_request',
  401: 'unauthorized',
  403: 'forbidden',
  404: 'not_found',
  413: 'payload_too_large',
  415: 'unsupported_media_type',
  429: 'rate_limited',
};

/** Accepts any context: also used by middleware typed without the app's env (bodyLimit). */
export function errorJson(
  c: Context,
  status: ContentfulStatusCode,
  code: ApiErrorCode,
  message: string,
  extra: ApiErrorExtra = {},
) {
  const body: ApiErrorBody = { error: { code, message, ...extra } };
  return c.json(body, status);
}

export const onError: ErrorHandler<AppEnv> = (err, c) => {
  if (err instanceof ApiError) return errorJson(c, err.status, err.code, err.message, err.extra);
  if (err instanceof HTTPException) {
    const code = CODE_BY_STATUS[err.status];
    if (code) return errorJson(c, err.status, code, 'Request rejected');
  }
  // A busy database is a retryable 503, not an internal error (N-1).
  if (isTransactionUnavailable(err)) {
    log('warn', { event: 'transaction_unavailable', requestId: c.get('requestId') });
    return errorJson(c, 503, 'unavailable', 'Try again shortly');
  }
  // Unexpected: log the error class and code only. Messages can carry row data
  // (e.g. Postgres constraint details), and stack traces never leave the server.
  log('error', {
    event: 'unhandled_error',
    requestId: c.get('requestId'),
    errorName: err.name,
    errorCode: 'code' in err && typeof err.code === 'string' ? err.code : undefined,
  });
  return errorJson(c, 500, 'internal', 'Internal error');
};

export const notFound: NotFoundHandler<AppEnv> = (c) => errorJson(c, 404, 'not_found', 'Not found');
