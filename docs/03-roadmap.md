# Zdravka — roadmap

> Stage: ARCHITECT · Date: 2026-12-08. Milestones are vertical slices, riskiest
> first, each sized for one engineer session. Task ids (`M2.3`) are referenced
> by the [threat model](security/threat-model.md). A milestone is done only when
> its acceptance criteria, tests and performance checks pass (definition of done
> in [`../CLAUDE.md`](../CLAUDE.md)).

> **Build-then-verify mode (author's decision, 2026-12-09).** M1–M7 are written
> in one go on branch `feat/build`: per milestone only `pnpm typecheck` and
> `pnpm lint` run, tests are written with the code but not run, migrations are
> applied only to local Docker Postgres. A checked box below means **the code is
> written**; tests, CI, design review, security pass, migrations on Neon,
> deploy and load tests all happen in **M8**, which verifies every milestone's
> acceptance criteria. On-device checks run after M9 (author's decision,
> 2026-12-08).

## Estimate and scope

| Milestone | Days | Risk |
|---|---|---|
| M0 Foundation and spikes | 1.5 | High (Prisma 7 on Workers, SQLCipher, CPU) |
| M1 Accounts, camps, invites, RLS baseline | 1.5 | Medium |
| M2 Sync engine, children and plans | 3.0 | **Highest** |
| M3 Medication rounds and reminders | 2.5 | High |
| M4 Diary, ticks and body map | 1.5 | Medium |
| M5 Parent web and inbox (+ Android push) | 2.5 | Medium |
| M6 Documents, report, retention | 1.5 | Medium |
| M7 Demo and store-ready | 1.0 | Low |
| M8 Hardening and README | 1.5 | Low |
| **Total (MVP, full scope approved 2026-12-08)** | **16.5 ≈ 3.5 weeks** | |
| M9 Ship to TestFlight (optional) | 0.5 + Apple review time | Blocked by the paid Apple account |

**What the own backend costs.** Compared with the original Supabase plan, own
auth (+1 d), the server side of sync and change capture (+1 d), files through
the Worker (+0.5 d) and the RLS request context (+0.5 d) add about **3 days**;
dropping TestFlight / Play publication saves about **1.5 days**. Net **+1.5
days**. At the gate the author kept the full scope (*«Оставить всё, ~3,5
недели»*, 2026-12-08), so the MVP is about **16.5 engineer-days, roughly 3.5
weeks**. If M2 overruns by more than two days, apply the
[ADR-0008 fallback](adr/0008-offline-sync-protocol.md#fallback) (child and plan
edits online-only), which saves about one day.

Items an earlier draft proposed to postpone, **kept in the MVP by the author**:
1. Offline copies of documents on medic devices — M6.3.
2. `expo-background-task` extension of the reminder window — M3.5.
3. Web-only demo of the parent form with Turnstile on the landing page — M7.2b.
4. Configurable re-reminder interval (30 / 60 / 120 min) — M3.4b.
5. Departure board (*Tabule odjezdu*) as its own screen — M5.5b.

Running iOS only in Expo Go (author's decision, 2026-12-08) does not change the
estimate: runtime mode detection and the demo-only guard (+0.25 d) offset the
dropped iOS simulator build (−0.25 d).

## Manual tasks that gate milestones

Steps, links and checks for each task are kept in the author's private task
list outside the repository; [`infra/cloudflare.md`](infra/cloudflare.md) has
the Cloudflare part.

| Needed for | Task (author) |
|---|---|
| M0 | Expo account + `eas login`; **Expo Go from the App Store on the author's iPhone**, signed in to the same Expo account; Android phone (or Android Studio emulator) for the dev build |
| M0 (deploy) | GitHub repository; Neon branch `preview` (project `zdravka` exists: Postgres 18, Frankfurt, default branch `production`); Hyperdrive configs; R2 enabled; `workers.dev` subdomain |
| M1 | `zdravka_app` login + password in Neon; Worker secrets (`BETTER_AUTH_SECRET`, `LOG_HASH_SALT`) |
| M5 | Firebase project + Android app + FCM V1 key uploaded to EAS; `EXPO_ACCESS_TOKEN` secret |
| M7 | **Turnstile widget (required for M7.2b, the web-only demo form)**; keystore backup from EAS |
| M8 | OK for the load test on preview; OK to publish the GitHub Release |
| M9 | Apple Developer Program ($99/year) |

---

## M0 — Foundation and spikes

**Goal:** an empty but real system end to end — monorepo, CI, local Postgres,
a Worker serving a static page and `/api/v1/health` from a Cloudflare preview
URL, and an Expo dev build that opens an encrypted DB — with the three riskiest
technical assumptions proven or replaced.

- [x] M0.1 pnpm workspace (`apps/mobile`, `apps/web`, `apps/api`, `packages/contracts`, `packages/domain`, `packages/tokens`), TypeScript strict + `noUncheckedIndexedAccess`, ESLint (bans `$queryRawUnsafe`/`$executeRawUnsafe`, `dangerouslySetInnerHTML`), Prettier, Vitest; versions verified and pinned (Expo SDK 58, Next.js 16.5.x patched, Prisma `^7`, Hono, Better Auth 1.7.x, zod 4, wrangler ≥ 4.148)
  — *done 2026-12-08:* Next.js 16.5.1, React 19.3.1 (web) / 19.3.0 (Expo), Expo SDK 58.1.1, Prisma 7.10.1, Better Auth 1.7.30, zod 4.6.7, wrangler 4.171.1, TypeScript 6.0.3 (typescript-eslint does not support 7 yet), ESLint 10.16.0, Vitest 5.1.2; Hono 4.13.23 because 5.0.0 was under pnpm's 24-hour release-age guard
- [x] M0.2 GitHub Actions: install with cache, typecheck, lint, unit tests, gitleaks, `npm audit --audit-level=high`; CodeQL workflow; Dependabot
  — *done:* every job's steps green locally (actionlint, gitleaks, `pnpm audit`, fresh clone); the first GitHub run follows the push. Extra step: bundle secret scan with canaries (`pnpm check:bundle-secrets`)
- [x] M0.3 Docker Compose Postgres 18; `prisma7.config.ts`; first migration = `prisma/schema.prisma` + `db/rls.sql` §1–2 (schemas, roles, grants, constraints, counters); `prisma migrate diff` check in CI
- [x] M0.4 Worker skeleton: Hono router, `/api/v1/health`, error envelope, request id, structured logger (no PII), security-header middleware; `apps/web` static export with a placeholder landing; `_headers` generation with CSP script hashes
- [x] M0.5 **Spike A — data path:** Prisma 7 (`prisma-client`, `runtime = "workerd"`, `adapter-pg`) over Hyperdrive (caching off) from the deployed preview; interactive transaction with `set_config('app.user_id', …, true)`; prove a second request on a reused connection sees no actor; record CPU ms of a 50-row insert in Workers Logs
  — *done 2026-12-08 on the preview* (ADR-0004 § M0 outcome): the actor never outlives its transaction, also on a reused backend; 50 sequential inserts ≈ 1.2 s wall (round trips, so M2.3 batches), Worker CPU 76–233 ms for the spike, 0–6 ms for health; the spike route is removed
- [ ] M0.6 **Spike B — device store:** Expo SDK 58 app with expo-router; Android dev build via EAS and the same JS in Expo Go on the iPhone; `expo-sqlite` with `useSQLCipher` (Android), key from SecureStore; runtime mode detection (`PRAGMA cipher_version` + Expo Go check): encrypted mode required in builds, unencrypted demo-only mode in Expo Go; Drizzle migration runs in both; `allowBackup: false`; CI check that every native dependency is an Expo SDK module included in Expo Go
  — *code, tests and CI check done* (ADR-0012 § M0 outcome). **On-device check deferred to after M9 by the author's decision (2026-12-08)**: the EAS Android dev build and the Expo Go check on the iPhone run once, on the finished app.
- [ ] M0.7 **Spike C — auth:** Better Auth anonymous + bearer in the Worker with the Prisma adapter; sign in from the Android dev build and from Expo Go; token in SecureStore
  — *Worker side done and tested; app code done* (ADR-0006 § M0 outcome). **Sign-in on both phones deferred to after M9 by the author's decision (2026-12-08).**
- [x] M0.8 Deploy to `zdravka-preview` (manual `wrangler deploy --env preview` with the author's yes); Neon `preview` branch migrated
  — *done 2026-12-08:* migration `20261208144919_init` on Neon `preview`; Hyperdrive `zdravka-preview`; https://zdravka-preview.bohdan-herman.workers.dev serves the placeholder (per-page CSP) and `/api/v1/health`
- [x] M0.9 `packages/tokens`: placeholder `tokens.css` + generator to `dist/native.ts` (values come from the design-director)
  — *done:* real tokens from the design-director; the generator runs in `prepare`, CI runs it with `--check`

**Acceptance:** `pnpm test` and CI are green; the preview URL serves the
landing placeholder and `/api/v1/health`; the Android dev build opens an encrypted DB and Expo Go on the
iPhone runs in the detected unencrypted demo mode without crashing;
the three spikes have a written outcome (works / fallback chosen) appended to
the relevant ADRs.
*M0 closed on 2026-12-08 without the on-device part:* CI green, preview live, spikes A–C written up; the two phone checks above are deferred to after M9 by the author's decision.
**Tests:** unit (logger redaction, header middleware), integration (RLS context
does not leak across pooled connections), CI gitleaks.
**Closes:** T-01 (partly), T-05, T-28, T-29, T-31, T-32, T-39, T-40, T-41.
**Performance checks:** Worker CPU per request recorded; cold-start of the
empty dev build recorded as a baseline. The account is on Workers Paid;
the measured CPU sets the budget in the architecture NFRs.

## M1 — Accounts, camps, invites, RLS baseline

**Goal:** a medic creates a camp without e-mail, invites a leader by QR, and
every table is protected in the app layer and in Postgres.

- [x] M1.1 Better Auth config: anonymous + bearer, `generateId: "uuid"`, 60-day sliding sessions, cookie cache off, IP tracking off, DB rate-limit storage with `cf-connecting-ip`; profile trigger; `PUT /me/profile`; verify how session tokens are stored and document it
  — *written:* rate limiting is the `RL_AUTH` binding instead of the DB limiter (ADR-0006 § M0 outcome); account deletion with the last-medic guard (ADR-0006 § M1 outcome); CPU per session request investigated, Better Auth stays per request ([`perf/m1-cpu.md`](perf/m1-cpu.md))
- [x] M1.2 `withRequestContext` + `server/auth/policies.ts` (deny by default) + all RLS policies and helper functions from `db/rls.sql` §3–8 as migrations; Prisma global `omit` for token hashes
  — *written:* migration `20261209090000_m1_rls_baseline` (§3–5, §7a, §8; §6 → M2.2, §7b → M5.4, §7c–e → M6.5, §7f → M7.1), applied to local Docker only
- [x] M1.3 Camps (`app.create_camp`), invites (create, QR display, in-app scan, `app.redeem_invite`), members (list, role change, revoke → 403 path)
- [x] M1.4 **Tenant-isolation suite (mandatory):** for every endpoint and every table, A cannot list/read/write B's data — through the API and directly in Postgres as `zdravka_app` with each actor setting; leader vs medic; no-actor transactions see nothing
  — *written, runs in M8:* `apps/api/src/server/tenant-isolation.integration.test.ts`
- [x] M1.5 App security shell: biometric gate (start + 5 min background), blurred privacy cover, passcode-required check, sign-out and *Delete account* (destroys DB + key), last-medic guard; in Expo Go: check Face ID / passcode behaviour on the iPhone (skip the lock with a visible banner if unavailable) and enforce the demo-only guard of the unencrypted mode
  — *written:* the iPhone check is deferred to after M9; the Expo Go fallback (lock off, said in *Tábor → Zabezpečení*) is coded; the demo-only guard is enforced by the server
- [x] M1.6 Rate-limit bindings on sign-in, invite redeem and all API routes

**Acceptance:** US-01, US-02, US-20 (gate part), US-22 pass on Android (APK)
and on the iPhone in Expo Go (lock as far as Expo Go allows); isolation suite
green.
**Tests:** integration (policies, RLS, functions), component (invite QR, gate),
Maestro flow "create camp → invite → join" on Android.
*Written:* `camps.integration.test.ts`, `tenant-isolation.integration.test.ts`,
`policies.test.ts`, component tests in `apps/mobile/src/**`, Maestro flow
`apps/mobile/.maestro/m1-create-camp-invite.yaml` (joining needs a second
phone's camera; redemption is covered by the API tests). Running them: M8;
the Maestro run and both phones: after M9.
**Closes:** T-02, T-03 (cover), T-07, T-11, T-12, T-13, T-18 (auth part), T-19.
**Performance:** sign-in and camp creation ≤ 300 ms p95 server time on preview.

## M2 — Sync engine, children and plans

**Goal:** two phones edit offline and converge; the medic manages children and
medication plans.

- [x] M2.1 `packages/contracts`: entity DTOs, `Mutation`, `MutationResult`, `Change`, pull/push schemas (zod 4, `.strict()`)
- [x] M2.2 Change capture: counters, `app.capture_change` triggers, audience; `GET /sync/pull` (keyset, limit 500, audience filter, 403/409/410)
- [x] M2.3 `POST /sync/push`: one transaction, savepoint per mutation, `applied_mutations`, append-only inserts, versioned updates, `id_taken`, server-derived actor fields, body limits.
  **Batched writes (binding, from spike A):** one database round trip costs ≈ 25 ms on the preview (50 sequential inserts = 1.05–1.47 s), so inserts are grouped per table and written with one multi-row statement per table; savepoints only around versioned updates that can conflict; a constant number of round trips (≈ 8–10) independent of batch size, plus one per versioned edit (ADR-0004 § M2 outcome)
- [x] M2.4 Device sync: outbox in the same SQLite transaction as the write, push loop with backoff, pull/apply per page, cursor, rebase rule, triggers (start, foreground, connectivity, after write, 15 s foreground, pull-to-refresh), wipe on 403/410
- [x] M2.5 Children list (FlashList), child card with critical strip, child and plan editors (medic), sync pill (offline / pending n / syncing / synced)
- [x] M2.6 *Sync problems* list (conflicts, rejections) and *Diagnostika* screen
- [x] M2.7 Property-based sync test (fast-check, two simulated devices, random failures incl. "committed but response lost") against the real API + Postgres; compaction unit test
  — *written 2026-12-09, not run (build-then-verify):* the property test drives the real data layer (push/pull in request transactions as `zdravka_app`, same zod parsing as HTTP) so the per-user rate limits do not throttle 1,000 runs; the HTTP path is covered by `sync.integration.test.ts`. There is no compaction yet (the change log is kept until the 6-month purge, M6), so there is no compaction test; the Maestro offline flow is written with M8. Children list, card and editors are built; the card's timeline, body map and documents arrive with M3/M4/M6.

**Acceptance:** US-03, US-04 offline; the property test passes 1,000 runs with
zero lost or duplicated entries; airplane-mode edits on two devices converge.
**Tests:** unit (rebase, backoff), integration (push/pull, idempotency,
conflict), property test, Maestro offline flow on Android.
**Closes:** T-09, T-14, T-15, T-16, T-17, T-18.
**Performance:** pull (empty) ≤ 150 ms p95, push of 50 mutations ≤ 300 ms p95
on preview; initial sync of 2,000 changes ≤ 5 s on Wi-Fi; children list 60 fps.

## M3 — Medication rounds and reminders

**Goal:** the core loop — the right dose, on time, recorded with one swipe,
even in airplane mode.

- [x] M3.1 `packages/domain`: `expandSlots` (camp time zone, DST), `groupIntoRounds`, `slotState` (latest wins, `possible_double_dose`) — unit + property tests including a DST weekend
- [x] M3.2 *Today*: rounds timeline, swipe given / refused / not here, haptics at thresholds, progress ring, 5 s undo, empty state; accessible actions for every swipe
- [x] M3.3 Local notification scheduler: rolling 48 h, deterministic ids, ≤ 48 rounds, safety-net notification, per-device reminder setting, `POST_NOTIFICATIONS` and `SCHEDULE_EXACT_ALARM` flows with a visible inexact warning, Android channel "Léky"; payload privacy test
- [x] M3.4 *Not here* → re-reminder (default 60 min); double-dose card + `dose_review` entry
- [x] M3.4b Re-reminder interval setting (30 / 60 / 120 min, per device); changing it reschedules pending re-reminders
- [x] M3.5 `expo-background-task` in the Android build: extend the 48 h window and run one sync when the OS grants time (WorkManager, ≥ 15 min). On iOS (Expo Go) the window is extended on app open and foreground only
  — *written 2026-12-09, not run (build-then-verify):* undo is a new append-only dose status `undone` (migration `20261209130000_m3_dose_undone`, ADR-0009 § M3 outcome). Not built in M3 and left for the design review: the tablet two-column layout, hardware-keyboard shortcuts, the leader's *Moje oddíly* filter and deferring sync updates while a finger is on a row; the *Zapsat* button arrives with M4. The Maestro airplane-mode round and the manual worker trigger are M8 tasks.

**Acceptance:** US-05 … US-08 on Android (APK) and the iPhone (Expo Go) with airplane
mode on; reminders reschedule after a synced dose from the other device; the
re-reminder interval setting takes effect on pending re-reminders; on Android
the background task extends the window without opening the app.
**Tests:** domain property tests, scheduler unit tests with a fake notification
API (70 rounds → 48 scheduled; interval change reschedules), unit test of the
background-task body (window extension + one sync, idempotent), manual
Android check by triggering the worker in a debug build, component tests for
swipe rows, Maestro airplane-mode round on Android.
**Closes:** T-04, T-10.
**Performance:** notification tap → recorded dose ≤ 3 s; local write → UI ≤ 100 ms; swipe at 60 fps.

## M4 — Diary, ticks and body map

**Goal:** incidents and ticks in seconds, with automatic follow-ups.

- [x] M4.1 Entry composer (injury, illness, observation, PRN, parent contact), offline, ≤ 3 taps + text
- [x] M4.2 Body map (front/back SVG, long-press pin with spring, region lookup from `packages/domain`), tick entry
- [x] M4.3 Derived day-3 / day-14 checks in *Today* + `follow_up` entries + 09:00 notifications
- [x] M4.4 Corrections (`supersedes_id`, "corrected" marker) and the child timeline (keyset pagination)
  — *written 2026-12-09, not run (build-then-verify):* body regions and follow-up dates live in `packages/domain` (`body/`, `diary/`); the figure is the design prototype's path. *Kontakt s rodičem* stores *S kým* and *Jak* in `data` (`ParentContactData` replaces the empty object of the architecture draft). PRN doses are `prn_medication` diary entries (plan + dose), not dose events; *Jiný lék* (a medicine without a plan) is not offered. Not built: the tablet split, arrow-key pin moves (hardware keyboards) and the Android FAB collapse on scroll. Older timeline pages are read by keyset once; an old entry that arrives by sync while older pages are open shows after reopening the card.

**Acceptance:** US-09 … US-12.
**Tests:** domain (region lookup, follow-up dates incl. after camp end),
component (body map gestures, composer validation), integration (same-camp
trigger, append-only trigger).
**Closes:** T-17 (corrections path).
**Performance:** tick logged ≤ 10 s in a scripted run; timeline of 200 entries at 60 fps.

## M5 — Parent web and inbox (+ Android push)

**Goal:** parents submit from their phones; the medic triages in an inbox and
Android buzzes.

- [x] M5.1 Parent links: create (online), share sheet, revoke/reissue; status in the app
- [x] M5.2 `/f` (Next.js static, mobile-first): context fetch with the fragment token, questionnaire with autosave (24 h `localStorage`, cleared on submit), photo compression + upload, slow-3G behaviour, one-handed layout
- [x] M5.3 Declaration: signature pad, typed name, statements, date rule from `packages/domain` enforced on server and client
- [x] M5.4 Parent API: `context`, `documents`, `submissions` with link auth, `RL_PARENT`, idempotency keys, uniform errors
- [x] M5.5 *Došlé* inbox: unread state, swipe accept / dismiss / flag, accept → prefilled child or plan editor
- [x] M5.5b *Tabule odjezdu* (departure board) screen: every child with declaration status for the departure day (valid / missing / too early, rule from `packages/domain`), missing first, count badge on the inbox tab, offline from the last sync
- [x] M5.6 Android push: device registration, Expo Push client with access token, `inbox.new` + throttled `sync.hint`, token cleanup on `DeviceNotRegistered`
- [x] M5.7 Playwright e2e on a phone profile for `/f` (+ axe, header and CSP assertions)
  — *written 2026-12-09, not run (build-then-verify):* migration `20261209150000_m5_parent_links` (`app.resolve_parent_link`, `app.camp_medic_push_tokens`, `app.clear_push_token`, medic-only change capture of links, submissions and reviews); mobile local migration `0004_parents`. `FILES` (R2) and `RL_PARENT` arrive here instead of M6.1 because parent uploads need `PUT /files/{id}`. The declaration's signature is `drawn` (PNG upload) or `typed` (the approved alternative). `/f` shows a chooser while the declaration can be signed; the parent context carries the server's `today` in camp time. Swipe meanings in *Došlé*: right *Převzít*, left *Označit*, full left *Bez změn* (the design reveals two buttons on a partial left swipe — left for the design review). *Převzít* on a questionnaire opens the child editor prefilled; each new medicine has *Přidat do léků* (plan editor prefilled). Not built: the throttled `sync.hint` push (only `inbox.new`), *Kopírovat* (the system share sheet copies), document thumbnails in the inbox detail (file download is M6.1), the tablet split and a resend from the departure board (calling works).

**Acceptance:** US-13 … US-17; a submission appears in the inbox within 15 s
with both apps foregrounded, and as an Android notification when online.
**Tests:** Playwright + axe, API integration (date rule, scope, idempotency),
domain unit tests for declaration status (camp time zone, day before, too
early), component (inbox swipe, departure board ordering and badge), push
client unit tests with a mocked Expo API.
**Closes:** T-20, T-21, T-23, T-24, T-26, T-27, T-37, T-38.
**Performance:** `/f` LCP ≤ 2.0 s (Lighthouse mobile), JS ≤ 130 KB gz, CLS ≤ 0.05; parent submit ≤ 300 ms p95.

## M6 — Documents, report, retention

**Goal:** documents in the child card, a report for every family, and data
that disappears on time.

- [x] M6.1 `PUT/GET /files/{id}` through the R2 binding: policy, size, allowlist, magic bytes, SHA-256, audit event, safe download headers
- [x] M6.2 Camera capture → compress → stored in the encrypted DB → outbox → upload; documents drive in the child card; viewer with `FLAG_SECURE`
- [x] M6.3 Prefetch of the camp's documents to medic devices after sync (Wi-Fi or on request) as BLOBs in SQLCipher, with a storage counter and a per-camp cap (150 MB); offline viewer; never on leader devices
- [x] M6.4 Publish reports (camp update), `/r` page with birth-date check, print stylesheet, body-map rendering from coordinates
- [x] M6.5 Cron: `app.camps_due_for_purge` → R2 prefix delete → `app.purge_camp` → `app.housekeeping`; device wipe rules (14 days after end with empty outbox, 403, 410)
  — *written 2026-12-09, not run (build-then-verify):* migration `20261209180000_m6_documents_retention` (audit action `document_uploaded`, medic-only change capture of `child_documents`, `app.purge_camp`, `app.camps_due_for_purge`, `app.housekeeping`); mobile local migration `0005_documents` (`child_documents` + `document_blobs` BLOBs in SQLCipher). Cron `0 2 * * *` (production only) runs the purge. Medic photos are announced with `POST /camps/{id}/documents` and uploaded after each successful sync (not through the row outbox: bytes do not fit a sync batch); a resync keeps photos not yet uploaded. Reports publish only from the camp's last day (`409 camp_running` before). `/f` links to `/r` once reports are published. Not built: thumbnails in the documents grid (a kind icon instead: thumbnails would need decoded image files or a second BLOB), PDF viewing in the app (stored, not rendered), *Skrýt zprávy* (unpublish) and the per-child web preview on A14, the *opraveno* note and the planned-dose count (*13 z 14*) in the report, and the remaining-attempts count on the gate (the server does not return it).

**Acceptance:** US-18 (including offline viewing on a medic device in
airplane mode), US-19, US-21.
**Tests:** integration (upload validation matrix, audit row, purge idempotency
and refusal for camps not due, leader pull never contains documents), unit
tests for the prefetch queue (Wi-Fi only, cap, retry, wipe), e2e for `/r`,
scheduled-handler test with `--test-scheduled`.
**Closes:** T-06, T-08, T-22, T-25, T-34, T-35, T-36.
**Performance:** upload of a 600 KB photo ≤ 2 s on 4G; `/r` LCP ≤ 2.0 s.

## M7 — Demo and store-ready

**Goal:** a reviewer gets in within a minute, and the pipeline is ready for the
stores.

- [x] M7.1 Demo template generator in `packages/domain` (seeded, relative dates, 46 fictional children, five days of history) + `app.provision_demo_camp` + *Vyzkoušet demo* + daily cap + `RL_DEMO`
- [x] M7.2 Landing page `/`: video, APK download with SHA-256, iPhone demo video (Expo Go), privacy policy link
- [x] M7.2b Web-only demo: *Vyzkoušet formulář rodiče* → Turnstile (server-side `siteverify`) → `POST /api/v1/public/demo-parent-link` → a demo camp that expires after 24 h; `RL_DEMO` + daily cap
- [x] M7.3 EAS profiles `development` (Android), `preview`, `apk`, `production` (store-ready for both platforms, not built); app icon, splash, `targetSdkVersion` 36, version policy; keystore backup instructions
- [x] M7.4 `docs/store/`: privacy policy (also `/privacy`), App Store privacy label answers, Play Data safety + Health apps declaration answers, review notes, listing texts, screenshot list; `ios.privacyManifests` audit
- [ ] M7.5 Build `apk` and attach it to a GitHub Release (with the author's yes); record the iPhone demo in Expo Go with the built-in screen recorder
  — *written 2026-12-09, not run (build-then-verify):* migration `20261209210000_m7_demo` (`app.provision_demo_camp`: the whole generated camp in one call, daily cap counted under an advisory lock, demo lifetime ≤ 7 days; `parent_links.created_by_id` nullable for system-created web-demo links). The generator (`packages/domain/src/demo`) is seeded and takes the camp day: 6 for the app demo, 0 for the web demo (the camp starts tomorrow so the declaration can be signed). `RL_DEMO` (3 per 60 s, per IP and per user), `DEMO_DAILY_CAP` (300 production, 100 preview), optional secret `TURNSTILE_SECRET_KEY` (without it the web demo answers 503); hostname and action are checked only in production because Cloudflare's test keys return `example.com` without an action. Only `/` may load `challenges.cloudflare.com` (script and frame). Store material in `docs/store/`. M7.5 stays open: it needs the author's yes (EAS build, GitHub Release) and the phone. Not built: the app icon and splash images (design assets, not in the repo), the real app screenshot and the video in the landing hero (they come from the device checks), the collapsing nav menu on 375, and a demo-camp cleanup separate from the purge (expired demos go through `app.camps_due_for_purge`).

**Acceptance:** US-23 and US-24; a fresh Android phone installs the APK from
the README and reaches the demo in under a minute; a browser reaches the demo
parent form from the landing page without installing anything.
**Tests:** integration (demo provisioning, cap, Turnstile `siteverify` failure
and replay rejected), e2e landing → demo form with Cloudflare's Turnstile test
keys + axe.
**Closes:** T-33 (demo part), T-42, T-43, T-44.
**Performance:** demo provisioning ≤ 5 s end to end; landing JS ≤ 90 KB gz.

## M8 — Hardening, measurements, README

**Goal:** prove the claims with numbers and make the repository reviewable in
five minutes.

- [x] M8.1 Security pass: every threat-model item verified, `docs/security/checklist.md` (ASVS 5.0 L2) complete, dependency audit, secrets scan of history
  — *done 2026-12-09/10:* security review of M1–M7 with fixes and independent re-checks (`docs/security/reviews/2026-12-09-m1-m7.md`, *Resolution* parts 2 and 3); QA CRUD/RLS matrix and its 13 bugs fixed (`docs/qa/crud-and-filters.md`); gitleaks over the full history and `npm audit` in CI; CodeQL workflow.
- [x] M8.2 k6 load test on preview (with the author's OK): 50 virtual devices + departure spike, 20 req/s for 10 min, p95 ≤ 300 ms, errors < 0.5 %; results in `docs/perf/load-test.md`; Neon CU-hours checked after
  — *run 2026-12-10, results in `docs/perf/m8-load.md`:* 1,984 requests, 0 errors; server p95 pull 354 ms / push 531 ms and pull CPU p95 148 ms miss the targets (tuning open); 20 req/s not attempted from one network. Script: `load/zdravka.js` + `load/README.md` (k6 2.4.0 in Docker; 50 phones pulling every 15 s and pushing a round of 50 doses every 60 s, parent `/f` + context and `/r` + report, health). With the M8 rate limits and quotas left on, one machine (one network) stays under `RL_API` and `RL_PARENT`, so the 20 req/s target needs several networks; the run is 5 minutes. Results go to `docs/perf/m8-load.md`.
- [ ] M8.3 Accessibility: axe on all web pages, Lighthouse CI budgets, manual VoiceOver (iPhone, Expo Go) and TalkBack pass on hero screens, dynamic type at 200 %, reduced motion
  — *web part done:* axe in the Playwright suites of `/`, `/f` and `/r` (phone and desktop), design review of all web pages. **Deferred:** Lighthouse CI against the preview, and the VoiceOver / TalkBack / dynamic-type pass on the phones, which goes with the phone checks after M9 (author's decision).
- [ ] M8.4 Mobile performance: cold start (10 runs), 60 fps checks, bundle and APK size, on the Android release build only (Expo Go numbers are not representative); results in `docs/perf/mobile.md`
  — *bundle done:* Hermes bundle measured and budgeted in CI (`docs/perf/m8-bundle.md`, 6 MiB by the author's decision). **Deferred to after M9** with the APK (M7.5): cold start, frame rate and APK size.
- [ ] M8.5 48 h airplane-mode reminder soak on Android (APK) + iPhone (Expo Go) (scheduled vs fired log)
  — **deferred to after M9** with the phone checks and Maestro flows (author's decision).
- [x] M8.6 README: hero GIF, 90 s video, APK link, iPhone video, problem and solution, architecture diagram, key ADRs, security and performance sections with measured numbers, local setup in ≤ 5 commands, tests, "How this was built" (agent pipeline and human gates), "How this maps to AWS", what's next
  — *done 2026-12-10* without the parts that need the phones: the hero GIF, the videos and the APK link come with M7.5 after M9. The screenshots are the built web pages and the design prototype of *Dnes*.

**Acceptance:** all NFR targets met or honestly reported; no open high findings;
README complete.
**Closes:** remaining verification of all T-items; T-33.

## M9 — Ship to TestFlight (optional, blocked)

Runs only if the author buys the Apple Developer Program. App Store Connect
record, `eas build -p ios --profile production`, `eas submit`, internal testers,
APNs key via EAS (iOS remote push starts working), then external testing with a
public link after the first beta review. Re-check guideline 5.1.1(ix)
(healthcare apps from individuals) before external testing. EAS Build and
Submit run in the cloud, so Xcode is not needed — only the paid account. An iOS
build also brings SQLCipher, Face ID and background tasks to iOS.

## Later (not scheduled)

iOS development / release build (needs the paid Apple account) · English UI · CSV roster import and an organiser web view · e-mail OTP account
linking and recovery · realtime via a
Durable Object per camp · Sentry with PII scrubbing · iOS remote push (M9) ·
document-scanner edge detection · Claude vision certificate pre-fill
(opt-in, ADR-0011) · KHS inspection export · several camps per organisation ·
phone-to-phone sync without internet.
