# Security checklist (OWASP ASVS 5.0, level 2)

> Owner: engineer. Each control points to the code or test that satisfies it.
> Grouped by ASVS 5.0 chapter; threat ids (T-xx) refer to
> [`threat-model.md`](threat-model.md). Status after **M0** (2026-12-08).
> M8.1 completes the list and checks every item.

Legend: **done** — implemented and tested · **planned (Mx)** — roadmap task.

## V1 Encoding and sanitization

| Control | Status | Where |
|---|---|---|
| SQL only through Prisma queries or `$queryRaw`/`$executeRaw` tagged templates; `$queryRawUnsafe` / `$executeRawUnsafe` banned (T-28) | done | `eslint.shared.mjs` (`no-restricted-properties`); actor set with bind parameters in `apps/api/src/server/db/request-context.ts` |
| No `dangerouslySetInnerHTML`, `eval`, `new Function` (T-24) | done | `eslint.shared.mjs` |
| SQLCipher key inlined into `PRAGMA key` only after a strict hex check | done | `apps/mobile/src/local-db/database-key.ts`, `database-key.test.ts` (malformed key refused) |

## V2 Validation and business logic

| Control | Status | Where |
|---|---|---|
| zod at every boundary: API responses on the device, runtime config, raw SQL results | done | `packages/contracts`, `apps/mobile/src/api/client.ts`, `apps/api/src/config.ts`, `apps/api/src/server/db/request-context.ts` (actor id) |
| Strict objects: unknown fields rejected (no stack traces or extra data) | done | `packages/contracts/src/contracts.test.ts` |
| JSON request bodies ≤ 256 KiB (T-18) | done | `apps/api/src/app.ts` (`bodyLimit`), `app.test.ts` |
| Sync payload validation, mutation limits | planned (M2.1, M2.3) | |

## V3 Web frontend security

| Control | Status | Where |
|---|---|---|
| CSP without `unsafe-inline`: per-page SHA-256 script hashes for the static export, deny-all CSP on the API | done | `apps/web/scripts/headers.ts` + `headers.test.ts`; `apps/api/src/http/security-headers.ts` + `app.test.ts` |
| HSTS, `X-Content-Type-Options: nosniff`, `Referrer-Policy: no-referrer`, `Permissions-Policy`, `X-Frame-Options: DENY` + `frame-ancestors 'none'`, COOP, CORP | done | `packages/contracts/src/security-headers.ts` (shared), asserted in `apps/api/src/app.test.ts` and `apps/web/scripts/headers.test.ts` |
| Header assertions in Playwright e2e against the deployed pages | planned (M5.7) | |
| No third-party scripts or analytics | done | static export ships only same-origin scripts |

## V4 API and web service

| Control | Status | Where |
|---|---|---|
| One error envelope with stable codes; no stack traces or internal messages to clients | done | `apps/api/src/http/errors.ts`, `errors.test.ts` |
| `Cache-Control: no-store` on every API response | done | `apps/api/src/http/security-headers.ts` |
| `Origin` check on mutating browser endpoints | planned (M5.4) | |

## V6 Authentication

| Control | Status | Where |
|---|---|---|
| No passwords: anonymous device accounts (ADR-0006) | done | `apps/api/src/server/auth/auth.ts`; `auth.integration.test.ts` (no password stored) |
| Rate limit on sign-in: 5 per minute per IP (T-18) | done | `apps/api/src/http/rate-limit.ts`, `RL_AUTH` in `wrangler.jsonc`; `auth.integration.test.ts` |
| Turnstile on the public demo endpoint | planned (M7.2b) | |

## V7 Session management

| Control | Status | Where |
|---|---|---|
| Bearer token only in Keychain/Keystore, this device only (T-11) | done | `apps/mobile/src/api/session-store.ts` |
| Only HMAC-signed bearer tokens accepted; the raw token stored in `auth.sessions` is rejected (T-11) | done | `bearer({ requireSignature: true })`; `auth.integration.test.ts` |
| Server-side sign-out invalidates the session | done | `auth.integration.test.ts` |
| 60-day sliding expiry, cookie cache off (revocation is immediate) | done | `apps/api/src/server/auth/auth.ts` |
| Session listing and revocation per device | planned (M1.1) | |

## V8 Authorization

| Control | Status | Where |
|---|---|---|
| Runtime role `zdravka_app`: no superuser, no BYPASSRLS, owns nothing, no DDL, no access to token hashes or the sync counter (T-29) | done | `prisma/migrations/20261208144919_init`; `runtime-role.integration.test.ts` |
| Actor is transaction-local; never leaks to the next request on a pooled connection (T-32) | done | `request-context.ts`; `request-context.integration.test.ts` |
| Deny-by-default policies in the app layer + RLS ENABLE/FORCE on every table, tenant-isolation suite (T-12, T-13) | planned (M1.2, M1.4) | |

## V11 Cryptography

| Control | Status | Where |
|---|---|---|
| Device database encrypted with SQLCipher; 256-bit random key; refusal instead of plaintext in builds (T-01) | done (code), device check pending (M0.6) | `apps/mobile/src/local-db/open-database.ts`, `open-database.test.ts` |
| Unencrypted mode only in Expo Go, visibly flagged (T-45) | done (banner); demo-only guard planned (M1.5) | `DemoModeBanner.tsx`, `DiagnosticsScreen.test.tsx` |

## V13 Configuration

| Control | Status | Where |
|---|---|---|
| Secrets only in `.dev.vars` / `.env` (git-ignored) and `wrangler secret`; `.example` files list names only (T-39) | done | `.gitignore`, `.env.example`, `apps/api/.dev.vars.example`, `apps/mobile/.env.example` |
| Runtime config and secrets validated at startup of each request; names of bad keys logged, never values | done | `apps/api/src/config.ts`, `config.test.ts` |
| No secret, env file, connection string or private key in the Worker bundle or static assets | done | `scripts/check-bundle-secrets.ts` (canaries + `wrangler deploy --dry-run`), CI job `build` |
| gitleaks over the full history | done | CI job `security`, `.gitleaksignore` (one synthetic test fixture) |
| Android backups disabled (T-05) | done | `apps/mobile/app.config.ts` (`allowBackup: false`) |
| Supply chain: lockfile, exact versions, 24 h minimum release age, install scripts allow-listed, `pnpm audit --audit-level high`, Dependabot, CodeQL (T-41) | done | `pnpm-workspace.yaml`, `.github/` |
| Least-privilege CI token, owner DB URL only in the migrate job (T-40) | planned (with the deploy workflow) | |

## V14 Data protection

| Control | Status | Where |
|---|---|---|
| No IP addresses stored by auth (data minimisation) | done | `disableIpTracking`; `auth.integration.test.ts` |
| Health data never cached (`no-store`) | done | API headers |
| Retention date rule (6 months, Act 258/2000 Sb.) | done (domain rule); purge planned (M6.5) | `packages/domain/src/retention.ts` + tests |

## V16 Security logging and error handling

| Control | Status | Where |
|---|---|---|
| Structured JSON logs with an allow-list of fields: no names, tokens, IPs, bodies | done | `apps/api/src/http/logger.ts`, `logger.test.ts` |
| Unexpected errors logged by class and code only (DB messages can carry row data) | done | `apps/api/src/http/errors.ts`, `errors.test.ts` |
| Server-generated request id on every response; client ids ignored | done | `apps/api/src/http/request-id.ts`, `app.test.ts` |
| Audit log of security events | planned (M1.3, M6.1) | |
