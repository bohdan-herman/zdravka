import type { Context } from 'hono';
import type { z } from 'zod';
import { ApiError } from './errors.ts';

/**
 * Reads a JSON body and validates it with a contract. Mutating endpoints accept
 * only `application/json`; anything that fails the schema is a 400 with a
 * generic message (the issues never echo the input back).
 */
export async function parseJson<S extends z.ZodType>(c: Context, schema: S): Promise<z.output<S>> {
  const type = c.req.header('content-type') ?? '';
  if (!/^application\/json(?:;|$)/i.test(type)) {
    throw new ApiError(415, 'unsupported_media_type', 'Expected application/json');
  }
  let body: unknown;
  try {
    body = await c.req.json();
  } catch {
    throw new ApiError(400, 'bad_request', 'Malformed JSON');
  }
  return parseValue(schema, body);
}

/** Validates route params, query values or any other untrusted value. */
export function parseValue<S extends z.ZodType>(schema: S, value: unknown): z.output<S> {
  const parsed = schema.safeParse(value);
  if (!parsed.success) throw new ApiError(400, 'bad_request', 'Invalid request');
  return parsed.data;
}
