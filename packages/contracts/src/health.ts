import { z } from 'zod';

/** `GET /api/v1/health` — liveness only; it never touches the database. */
export const HealthResponse = z
  .object({
    ok: z.literal(true),
    version: z.string().min(1).max(40),
  })
  .strict();
export type HealthResponse = z.infer<typeof HealthResponse>;
