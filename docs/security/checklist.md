# Security checklist (OWASP ASVS 5.0, level 2)

> Owner: engineer. Each control points to the code or test that satisfies it.
> Grouped by ASVS 5.0 chapter; threat ids (T-xx) refer to
> [`threat-model.md`](threat-model.md). Status after **M7** (2026-12-09, code phase).
> M8.1 completes the list and checks every item.

Legend: **done** — implemented and tested · **written** — implemented with tests
written; the tests run in M8 (build-then-verify mode, roadmap note) ·
**planned (Mx)** — roadmap task.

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
| Sync payload validation, mutation limits: strict `Mutation` union, ≤ 100 mutations per push, ≤ 500 changes per pull, device clock ≤ 10 min ahead (T-09, T-14) | written | `packages/contracts/src/sync.ts`, `records.ts`, `children.ts`; `apps/api/src/server/sync/push.ts` (`precheck`); `sync.integration.test.ts` |
| Diary entries are append-only; a correction is a new entry with `supersedes_id` inside the same camp, the original stays visible (struck through) (T-17) | written | `append_only` and same-camp triggers (M1 migration); `apps/api/src/server/diary.integration.test.ts`; `apps/mobile/src/features/children/timeline.ts` + test |
| Server-derived actor fields: `recorded_by_id`, name snapshot, `device_id` and `received_at` come from the session and the server, never the payload (T-14, T-17) | written | `apps/api/src/server/sync/apply-records.ts`; `sync.integration.test.ts` (recorder from the session) |
| Idempotent push: `applied_mutations` per `mutationId`, `createMany … skipDuplicates`, stored results returned on retry (T-15) | written | `apps/api/src/server/sync/push.ts`; `sync.integration.test.ts` (answer lost), `sync.property.integration.test.ts` (1,000 runs) |
| Id squatting refused: an existing id of another camp or author → `id_taken` (T-16) | written | `apps/api/src/server/sync/apply-mutable.ts`, `apply-records.ts`; `sync.integration.test.ts`, `tenant-isolation.integration.test.ts` |
| Pull audience: change capture strips server-only columns; medic-only entities never reach leaders; role change → 409 `resync`, revocation → 403 and device wipe | written | `prisma/migrations/20261209120000_m2_change_capture`, `apps/api/src/server/sync/pull.ts`, `packages/domain/src/sync/engine.ts`; `sync.integration.test.ts`, `engine.test.ts` |
| Declaration date rule (day of departure or the day before, camp time zone) on server and client (T-26) | written (M5) | `packages/domain/src/declaration.ts` + test, `server/parents/parent.ts`, `parent.integration.test.ts` |
| Parent submissions idempotent per link and `clientSubmissionId`; documents per client id (T-24) | written (M5) | `server/parents/parent.ts`, `parent.integration.test.ts` |

## V3 Web frontend security

| Control | Status | Where |
|---|---|---|
| CSP without `unsafe-inline`: per-page SHA-256 script hashes for the static export, deny-all CSP on the API | done | `apps/web/scripts/headers.ts` + `headers.test.ts`; `apps/api/src/http/security-headers.ts` + `app.test.ts` |
| HSTS, `X-Content-Type-Options: nosniff`, `Referrer-Policy: no-referrer`, `Permissions-Policy`, `X-Frame-Options: DENY` + `frame-ancestors 'none'`, COOP, CORP | done | `packages/contracts/src/security-headers.ts` (shared), asserted in `apps/api/src/app.test.ts` and `apps/web/scripts/headers.test.ts` |
| Header assertions in Playwright e2e (local `wrangler dev`; against the deployed preview in M8) | written (M5, M7) | `apps/web/e2e/parent-form.spec.ts`, `e2e/landing.spec.ts` |
| No third-party scripts or analytics; the one exception is Cloudflare Turnstile on `/` only (script + frame from `challenges.cloudflare.com`, no other page allows it) | written (M7) | `apps/web/scripts/headers.ts` (`PAGE_THIRD_PARTY`) + `headers.test.ts`, `e2e/landing.spec.ts` |

## V4 API and web service

| Control | Status | Where |
|---|---|---|
| One error envelope with stable codes; no stack traces or internal messages to clients | done | `apps/api/src/http/errors.ts`, `errors.test.ts` |
| `Cache-Control: no-store` on every API response | done | `apps/api/src/http/security-headers.ts`, `security-headers.test.ts` (a route may only make it stricter: `private, no-store` on files) |
| `Origin` check on mutating requests: a browser `Origin` must equal the site's own origin (T-18) | written | `apps/api/src/http/origin.ts`; `camps.integration.test.ts` (cross-origin 403) |
| JSON bodies only (`415` otherwise), zod-parsed with `.strict()` | written | `apps/api/src/http/parse.ts`; `camps.integration.test.ts` |
| Uploads: type allow-list, announced size and SHA-256, magic bytes, 8 MiB own body limit, random keys, private R2 (T-25) | written (M5) | `server/files/files.ts` + test, `routes/files.ts`, `app.ts` |
| Demo provisioning limited: `RL_DEMO` per IP and per user, a global daily cap counted in SQL under an advisory lock, lifetime ≤ 7 days enforced in `app.provision_demo_camp`; generated data only, never client input (T-33, T-42) | written (M7) | migration `20261209210000_m7_demo`, `server/demo/provision.ts`, `routes/demo.ts`; `demo.integration.test.ts` |
| Web demo behind Turnstile: server-side `siteverify` (single-use tokens, replay → `timeout-or-duplicate`), hostname and action checked in production; body validated before the call; the visitor's IP is never sent, logged or stored (T-42) | written (M7) | `server/demo/turnstile.ts` + test, `routes/public.ts`; `demo.integration.test.ts`, `apps/web/e2e/landing.spec.ts` |
| Downloads only through the Worker after `documents.read`: `Content-Disposition: attachment`, `private, no-store`, `nosniff`, `CSP: sandbox`; keys derived server-side from the row, never from client paths; no `r2.dev`, no presigned URLs (T-25, T-34, T-35) | written (M6) | `server/files/files.ts` (`readDocument`, `downloadHeaders`, `objectKey`), `routes/files.ts`; `documents.integration.test.ts` |

## V6 Authentication

| Control | Status | Where |
|---|---|---|
| No passwords: anonymous device accounts (ADR-0006) | done | `apps/api/src/server/auth/auth.ts`; `auth.integration.test.ts` (no password stored) |
| Rate limit on sign-in: 5 per minute per IP (T-18) | done | `apps/api/src/http/rate-limit.ts`, `RL_AUTH` in `wrangler.jsonc`; `auth.integration.test.ts` |
| Rate limits on every staff route (300/min per IP and per user) and invite redemption (10/min per IP and per user) (T-07, T-18) | written | `apps/api/src/http/authenticate.ts`, `routes/invites.ts`, `RL_API` / `RL_INVITE` in `wrangler.jsonc`; `camps.integration.test.ts` (11th redemption → 429) |
| Invite tokens: 256 random bits, stored as SHA-256 only, one use, 24 h, revocable; one answer for unknown / used / revoked / expired (T-07) | written | `apps/api/src/server/security/tokens.ts`, `server/camps/invites.ts`, `app.redeem_invite` in `20261209090000_m1_rls_baseline`; `camps.integration.test.ts` |
| Invite QR read only in the app, never through a URL scheme (T-07) | written | `packages/contracts/src/camps.ts` (`parseInviteQr`), `apps/mobile/src/features/onboarding/JoinScreen.tsx` |
| Turnstile on the public demo endpoint | planned (M7.2b) | |
| Parent link: 256-bit token in the URL fragment, only its SHA-256 stored, one active link per child, expiry at the purge date, uniform 401 (T-20, T-21) | written (M5) | `server/parents/links.ts`, `http/parent-auth.ts`, `app.resolve_parent_link`, `parent.integration.test.ts` |
| `RL_PARENT` per IP before the lookup and per link hash after it (T-20) | written (M5) | `http/parent-auth.ts`, `wrangler.jsonc` |

## V7 Session management

| Control | Status | Where |
|---|---|---|
| Bearer token only in Keychain/Keystore, this device only (T-11) | done | `apps/mobile/src/api/session-store.ts` |
| Only HMAC-signed bearer tokens accepted; the raw token stored in `auth.sessions` is rejected (T-11) | done | `bearer({ requireSignature: true })`; `auth.integration.test.ts` |
| Server-side sign-out invalidates the session | done | `auth.integration.test.ts` |
| 60-day sliding expiry, cookie cache off (revocation is immediate) | done | `apps/api/src/server/auth/auth.ts` |
| Account deletion with the last-medic guard; the anonymous plugin's unguarded deletion endpoint is off (US-22) | written | `apps/api/src/server/auth/auth.ts` (`beforeDelete`), `server/accounts/deletion-guard.ts`; `camps.integration.test.ts` |
| Sign-out and account deletion wipe the device: database file, SQLCipher key, session token | written | `apps/mobile/src/account/session.ts`, `local-db/open-database.ts` (`destroyLocalDatabase`) |
| App lock on start and after 5 min in the background; privacy cover in the app switcher; no health data on a phone without a screen lock (T-02, T-03) | written | `apps/mobile/src/app-shell/*`, `security/app-lock.ts` + tests |
| Per-device session list in the app | not in M1: membership revocation (T-19) removes access; decide in M8.1 | |

## V8 Authorization

| Control | Status | Where |
|---|---|---|
| Runtime role `zdravka_app`: no superuser, no BYPASSRLS, owns nothing, no DDL, no access to token hashes or the sync counter (T-29) | done | `prisma/migrations/20261208144919_init`; `runtime-role.integration.test.ts` |
| Actor is transaction-local; never leaks to the next request on a pooled connection (T-32) | done | `request-context.ts`; `request-context.integration.test.ts` |
| Deny-by-default policies in the app layer: one action matrix per role, `authorize()` in every camp route, 403 alike for non-member / revoked / unknown camp (T-12) | written | `apps/api/src/server/auth/policies.ts` + `policies.test.ts` |
| RLS ENABLE + FORCE with policies on all 17 `public` tables; `SECURITY DEFINER` helpers with `search_path = ''` (T-13) | written | `prisma/migrations/20261209090000_m1_rls_baseline` |
| Tenant-isolation suite: every table directly in Postgres as `zdravka_app` per actor (medic, leader, parent link, none) and every endpoint through the API (T-12, T-13) | written | `apps/api/src/server/tenant-isolation.integration.test.ts`, `routes/camps.integration.test.ts` |
| Revoked member gets 403 on the next request (T-19) | written | `server/camps/members.ts` (`sync_epoch` bump); `camps.integration.test.ts` |
| Token hashes never leave the data layer (Prisma global `omit`) | written | `apps/api/src/server/db/client.ts` |
| A parent link reaches one child: first name and camp only; submissions and uploads scoped by RLS to the link (T-23) | written (M5) | `server/parents/parent.ts`, `withParentLink`, `parent.integration.test.ts` (tenant isolation) |
| Inbox, links and reviews only on medic devices (`audience = 'medic'` change capture); leaders' review pushes rejected | written (M5) | migration `20261209150000_m5_parent_links`, `parent.integration.test.ts` |
| Parent report needs a published camp and the child's birth date (403 `birth_date_mismatch`), rate-limited per IP and per link by `RL_PARENT`; every view audited (T-22) | written (M6) | `server/reports/reports.ts` + test, `routes/parent.ts`; `documents.integration.test.ts`, `apps/web/e2e/report.spec.ts` |
| Documents only on medic devices: `child_document` change capture with `audience = 'medic'`, leaders get 403 on download and never see the row in a pull; the app hides the segment and the routes for leaders | written (M6) | migration `20261209180000_m6_documents_retention`, `documents.integration.test.ts`, `app/(tabs)/children/{capture,document}.tsx` |

## V11 Cryptography

| Control | Status | Where |
|---|---|---|
| Device database encrypted with SQLCipher; 256-bit random key; refusal instead of plaintext in builds (T-01) | done (code), device check pending (M0.6) | `apps/mobile/src/local-db/open-database.ts`, `open-database.test.ts` |
| Unencrypted mode only in Expo Go, visibly flagged (T-45) | done | `apps/mobile/src/ui/Notice.tsx`, `DiagnosticsScreen.test.tsx` |
| Demo-only guard of the unencrypted mode, enforced by the server (`demo` camps, `demoOnly` redemption → `409 not_demo_camp`) (T-45) | written | `CreateCampScreen.tsx`, `JoinScreen.tsx`, `app.redeem_invite`; `camps.integration.test.ts` |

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
| Retention date rule (6 months, Act 258/2000 Sb.) | done (domain rule) | `packages/domain/src/retention.ts` + tests |
| Daily purge (cron `0 2 * * *`, production): R2 prefix delete first, then `app.purge_camp`, which refuses camps that are not due; `app.housekeeping` for expired sessions, links and invites (T-08 server side) | written (M6) | `server/retention/purge.ts` + test, `index.ts` (`scheduled`), migration `20261209180000_m6_documents_retention`, `documents.integration.test.ts` |
| Documents on the device only as BLOBs in SQLCipher; camera and manipulator temp files deleted at once; viewer with `FLAG_SECURE`, no share action; prefetch capped at 150 MB per camp, medic only (T-06) | written (M6) | `apps/mobile/src/features/documents/*` (`prefetch.test.ts`), `local-db/schema.ts` |
| Device wipe 14 days after the camp with an empty outbox; at once on 403/410 (T-08) | written (M6) | `apps/mobile/src/features/camp/retention.ts` + test, `sync/SyncProvider.tsx`, `sync/sqlite-store.ts` (`wipeCamp`) |
| Lock-screen notifications carry counts and times only, never names or health details; the payload holds only the round's instant (T-04) | written | `packages/domain/src/rounds/reminders.ts` (`rounds.test.ts` asserts no names), `apps/mobile/src/notifications/expo-api.ts` |
| Reminders cancelled on sign-out, account deletion and removal from a camp; no reminder outlives its data | written | `apps/mobile/src/account/session.ts`, `src/sync/SyncProvider.tsx`, `notifications/scheduler.test.ts` |
| Reminder reliability: 48-round budget, safety-net notification, visible warnings for denied notifications and exact alarms, background extension in the Android build (T-10) | written; 48 h soak in M8.5 | `packages/domain/src/rounds/reminders.ts`, `apps/mobile/src/notifications/*`, `features/today/TodayScreen.tsx` |
| Push text never names a child or a health detail; medics' Android tokens reachable from parent context only through `app.camp_medic_push_tokens`; dead tokens cleared (T-04) | written (M5) | `server/push/expo.ts` + test, `routes/parent.ts` |
| Parent form draft in `localStorage` for 24 h, keyed by a hash of the link (never the token), cleared on submit; photos re-encoded (EXIF dropped) | written (M5) | `apps/web/src/features/parent-form/draft.ts`, `image.ts` + tests |

## V16 Security logging and error handling

| Control | Status | Where |
|---|---|---|
| Structured JSON logs with an allow-list of fields: no names, tokens, IPs, bodies | done | `apps/api/src/http/logger.ts`, `logger.test.ts` |
| Unexpected errors logged by class and code only (DB messages can carry row data) | done | `apps/api/src/http/errors.ts`, `errors.test.ts` |
| Server-generated request id on every response; client ids ignored | done | `apps/api/src/http/request-id.ts`, `app.test.ts` |
| Audit log of security events: member invited, joined, role changed, revoked | written (team events; M6: `document_uploaded`, `document_read`, `report_viewed`, `reports_published`) | `server/camps/invites.ts`, `members.ts`, `app.redeem_invite` |
