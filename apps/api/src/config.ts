import { z } from 'zod';

/**
 * Runtime configuration, validated at the boundary. Secrets are read here and
 * nowhere else; a missing or weak secret fails the request with a generic 500
 * instead of running with a default.
 */
/**
 * A secret that may switch its feature off. Deployed Workers must set it
 * (`secrets.required`, M-3), so "off" is a decision: the value `off` or an
 * empty value means the feature is off.
 */
const switchableSecret = z.preprocess(
  (value) => (value === '' || value === 'off' ? undefined : value),
  z.string().min(20).optional(),
);

/** Cloudflare's published Turnstile test secrets: always pass, always fail, or "token spent". */
const TURNSTILE_TEST_SECRETS: ReadonlySet<string> = new Set([
  '1x0000000000000000000000000000000AA',
  '2x0000000000000000000000000000000AA',
  '3x0000000000000000000000000000000AA',
]);

export function isTurnstileTestSecret(secret: string): boolean {
  return TURNSTILE_TEST_SECRETS.has(secret);
}

const RuntimeConfig = z
  .object({
    APP_ENV: z.enum(['development', 'preview', 'production']),
    PUBLIC_BASE_URL: z.url({ protocol: /^https?$/ }),
    BETTER_AUTH_URL: z.url({ protocol: /^https?$/ }),
    BETTER_AUTH_SECRET: z.string().min(32),
    /** ADR-0009: Expo Push "enhanced security" token; `off` switches Android push off. */
    EXPO_ACCESS_TOKEN: switchableSecret,
    /** M7.2b: `off` switches the web demo off (`POST /public/demo-parent-link` answers 503). */
    TURNSTILE_SECRET_KEY: switchableSecret,
    /** Demo camps per rolling 24 h (T-42). */
    DEMO_DAILY_CAP: z.coerce.number().int().min(0).max(10_000).default(300),
  })
  // L-2: a test secret makes Turnstile pass for anyone, so a deployed Worker refuses it.
  .refine(
    (config) =>
      config.APP_ENV === 'development' ||
      config.TURNSTILE_SECRET_KEY === undefined ||
      !isTurnstileTestSecret(config.TURNSTILE_SECRET_KEY),
    { path: ['TURNSTILE_SECRET_KEY'], message: 'a Turnstile test secret outside development' },
  );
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
