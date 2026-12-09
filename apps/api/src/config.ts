import { z } from 'zod';

/**
 * Runtime configuration, validated at the boundary. Secrets are read here and
 * nowhere else; a missing or weak secret fails the request with a generic 500
 * instead of running with a default.
 */
const RuntimeConfig = z.object({
  APP_ENV: z.enum(['development', 'preview', 'production']),
  PUBLIC_BASE_URL: z.url({ protocol: /^https?$/ }),
  BETTER_AUTH_URL: z.url({ protocol: /^https?$/ }),
  BETTER_AUTH_SECRET: z.string().min(32),
  /** Optional (ADR-0009): Expo Push "enhanced security" token; without it push is off. */
  EXPO_ACCESS_TOKEN: z.preprocess(
    (value) => (value === '' ? undefined : value),
    z.string().min(20).optional(),
  ),
  /** Optional (M7.2b): without it `POST /public/demo-parent-link` answers 503. */
  TURNSTILE_SECRET_KEY: z.preprocess(
    (value) => (value === '' ? undefined : value),
    z.string().min(20).optional(),
  ),
  /** Demo camps per rolling 24 h (T-42). */
  DEMO_DAILY_CAP: z.coerce.number().int().min(0).max(10_000).default(300),
});
export type RuntimeConfig = z.infer<typeof RuntimeConfig>;

export class ConfigError extends Error {
  override readonly name = 'ConfigError';
}

/** Takes the raw Worker env (bindings, vars and secrets) and returns only validated settings. */
export function readConfig(env: object): RuntimeConfig {
  const parsed = RuntimeConfig.safeParse(env);
  if (!parsed.success) {
    // Only the names of the broken keys, never their values.
    const keys = [...new Set(parsed.error.issues.map((issue) => String(issue.path[0])))].join(', ');
    throw new ConfigError(`invalid runtime configuration: ${keys}`);
  }
  return parsed.data;
}
