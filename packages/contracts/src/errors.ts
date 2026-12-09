import { z } from 'zod';

/** Stable machine-readable error codes. Clients branch on these, never on `message`. */
export const ApiErrorCode = z.enum([
  'bad_request',
  'unauthorized',
  'forbidden',
  'not_found',
  'conflict',
  'gone',
  'payload_too_large',
  'unsupported_media_type',
  'rate_limited',
  'internal',
  // Domain codes (docs/02-architecture.md § 9)
  'invalid_invite',
  'not_demo_camp',
  'last_medic',
  'resync',
  'camp_closed',
  'too_early',
  'demo_cap_reached',
  'birth_date_mismatch',
  'camp_running',
  'turnstile_failed',
  'unavailable',
]);
export type ApiErrorCode = z.infer<typeof ApiErrorCode>;

/** Every non-2xx JSON response of `/api/v1` has this shape (docs/02-architecture.md § 9). */
export const ApiErrorBody = z
  .object({
    error: z
      .object({
        code: ApiErrorCode,
        message: z.string().max(200),
      })
      .strict(),
  })
  .strict();
export type ApiErrorBody = z.infer<typeof ApiErrorBody>;
