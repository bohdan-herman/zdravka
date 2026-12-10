import { createMiddleware } from 'hono/factory';
import { routePath } from 'hono/route';
import type { AppEnv } from './types.ts';

/**
 * Structured JSON logs for Workers Logs. Privacy by construction: only the
 * fields below are ever written; anything else passed in is dropped. There is
 * no field for names, health text, tokens, IP addresses or request bodies.
 */
const ALLOWED_FIELDS = new Set([
  'event',
  'requestId',
  'method',
  'route',
  'status',
  'durationMs',
  'actor',
  'errorName',
  'errorCode',
  'count',
  // Turnstile siteverify failures: a fixed reason, Cloudflare's error-code
  // vocabulary and two booleans — never the token or the secret.
  'reason',
  'errorCodes',
  'hostnameOk',
  'actionOk',
]);
const MAX_STRING = 120;

export type LogLevel = 'info' | 'warn' | 'error';
export type LogValue = string | number | boolean;

export function toLogLine(level: LogLevel, fields: Readonly<Record<string, unknown>>): string {
  const record: Record<string, LogValue> = { level };
  for (const [key, value] of Object.entries(fields)) {
    if (!ALLOWED_FIELDS.has(key)) continue;
    if (typeof value === 'string') record[key] = value.slice(0, MAX_STRING);
    else if ((typeof value === 'number' && Number.isFinite(value)) || typeof value === 'boolean')
      record[key] = value;
  }
  return JSON.stringify(record);
}

export function log(level: LogLevel, fields: Readonly<Record<string, unknown>>): void {
  const line = toLogLine(level, fields);
  if (level === 'error') console.error(line);
  else if (level === 'warn') console.warn(line);
  else console.log(line);
}

/** One line per request: the route pattern (not the raw URL), status and duration. */
export const requestLogger = createMiddleware<AppEnv>(async (c, next) => {
  const started = Date.now();
  await next();
  log('info', {
    event: 'request',
    requestId: c.get('requestId'),
    method: c.req.method,
    route: routePath(c, -1),
    status: c.res.status,
    durationMs: Date.now() - started,
  });
});
