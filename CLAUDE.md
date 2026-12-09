# Zdravka — project memory

Offline-first phone app for the medic of a children's camp (Czech law: Act
258/2000 Sb.). Medication rounds with on-device reminders, injuries and tick
bites on a body map, parents' questionnaires and declarations arriving in an
inbox from a mobile-web form, a health report per family, and a 6-month
retention purge. A portfolio project focused on a shipped-quality,
offline-first mobile app.

**All data is fictional. Never enter, seed or commit real personal or health data.**

## Status

Stage: **M0 done** (merged to `main`, 2026-12-08): CI green, preview live at
`zdravka-preview` with `/api/v1/health`, Neon `preview` migrated. The checks on
both phones (EAS Android build, Expo Go on the iPhone, Maestro) are deferred to
**after M9** by the author's decision.
**Build-then-verify mode** (author's decision, 2026-12-09): M1–M7 are written
in one go on branch `feat/build` — per milestone only `pnpm typecheck` and
`pnpm lint`; tests are written but run in **M8**, together with CI, design
review, security pass, migrations on Neon, deploy and load tests. Migrations
reach only local Docker until then. Roadmap boxes mean "code written".
Current: **M1–M7 written** (accounts, camps, RLS; sync; rounds and reminders;
diary and body map; parent links, `/f` form, *Došlé*, departure board, Android
push; documents, `/r` report, retention purge and device wipe; demo camps,
landing with the Turnstile web demo, `/privacy`, store material).
**M8 verification: tests green, review fixes applied** (design and security
reviews of 2026-12-09, each with *Resolution* sections for parts 2 and 3:
fixed and deferred, including the independent re-checks' findings).
Still open in M8, each only with the author's yes: CI on GitHub, migrations on
Neon `preview`, deploy, load tests.
Release target: **store-ready, not published** — Android APK (GitHub Release)
+ an iPhone screen recording of the app in Expo Go. No TestFlight / Google Play (author's decision,
2026-12-08). Optional M9 ships to TestFlight if the Apple account is bought.

## Stack

| Layer | Choice |
|---|---|
| Mobile | Expo SDK 58 (React Native 0.88, New Architecture; pinned to the SDK of App Store Expo Go), expo-router, Reanimated, Gesture Handler, FlashList, react-native-svg, expo-sqlite + SQLCipher, Drizzle (local), expo-notifications, expo-secure-store, expo-local-authentication |
| Web | Next.js 16 **static export** (`output: 'export'`), React 19, Tailwind CSS 4 — landing, parent form `/f`, report `/r`, `/privacy` |
| API | Cloudflare Worker (Workers Paid), Hono, Better Auth (anonymous + bearer), zod 4 contracts shared with the app and web |
| Data | Neon Postgres 18 (Frankfurt) via Hyperdrive (caching off), Prisma 7 (`prisma-client`, `adapter-pg`), RLS as second line |
| Files | R2 (EU), only through the Worker's binding |
| Push | Local notifications (both platforms); remote push Android only via Expo Push → FCM |
| Builds | EAS Build Free (Android APK); iOS only in Expo Go on the author's iPhone (no Xcode, no Apple account); GitHub Actions CI |

No Supabase, no OpenNext, no AI in the MVP (see ADRs 0002, 0003, 0011).

## Repository map

```
apps/mobile      Expo app (app/ = routes only; src/features, local-db, sync, notifications, security, ui)
apps/web         Next.js static export (src/app routes only; src/features)
apps/api         Worker: src/routes (thin) → src/server/** (data access layer, the only Prisma user)
packages/contracts  zod schemas for every API and sync payload
packages/domain     pure TS: schedules, rounds, slot state, follow-ups, declaration rule, body map, demo generator
packages/tokens     src/styles/tokens.css (design tokens) + generator for React Native
prisma/          schema.prisma + migrations (Prisma Migrate owns DDL)
db/rls.sql       architect's draft of roles, functions, triggers, RLS → moved into migrations in M0/M1
```

## Docs

- `docs/01-brief.md` — personas, user stories US-01…US-24, MVP and non-goals, demo script
- `docs/02-architecture.md` — diagrams, data model, auth model, sync, API contracts, NFRs, env vars, AWS mapping
- `docs/adr/` — 0001 Expo · 0002 one Worker (Hono + static Next) · 0003 Neon · 0004 Prisma + RLS · 0005 migrations · 0006 auth · 0007 R2 · 0008 offline sync · 0009 notifications · 0010 build/release · 0011 AI · 0012 on-device protection
- `docs/security/threat-model.md` — T-01…T-44 mapped to roadmap tasks
- `docs/security/checklist.md` — OWASP ASVS 5.0 L2 controls → code and tests (engineer)
- `docs/perf/` — measured performance numbers (M0 baseline first)
- `docs/infra/cloudflare.md` — Cloudflare setup, free-tier budget; config in `apps/api/wrangler.jsonc`
- `docs/03-roadmap.md` — milestones M0…M9, estimate, manual tasks per milestone
- `docs/design/**` — design direction, system, components, screens (design-director)

## Commands

Node 24 and pnpm 12 (`packageManager` in package.json); Docker for Postgres.

```
pnpm install                          # also runs `prepare`: native tokens, Prisma client, Worker Env types
cp .env.example .env                  # owner URL for Prisma Migrate (local values are in the file's comments)
cp apps/api/.dev.vars.example apps/api/.dev.vars   # APP_ENV=development, http://localhost:8787 URLs, a 32+ char secret
pnpm db:up                            # Postgres 18 in Docker on 127.0.0.1:56432 (creates zdravka_app LOGIN locally)
pnpm db:deploy                        # apply migrations (pnpm db:migrate = prisma migrate dev for new ones)
pnpm db:check                         # schema and migrations agree (prisma migrate diff --exit-code)

pnpm dev:api                          # web static export + wrangler dev on http://0.0.0.0:8787 (API + pages)
pnpm dev:mobile                       # expo start (dev build); `pnpm --filter @zdravka/mobile start:go` for Expo Go
                                      # set EXPO_PUBLIC_API_BASE_URL in apps/mobile/.env (Mac's LAN IP or the preview URL)

pnpm lint && pnpm typecheck && pnpm format:check
pnpm test                             # unit (Vitest, Node) + API in workerd + mobile (jest-expo)
pnpm test:integration                 # API in workerd against Docker Postgres as zdravka_app (needs db:up + db:deploy)
pnpm --filter @zdravka/web e2e        # Playwright (phone + desktop, axe, headers) against `pnpm dev:api`
pnpm build                            # static export + Worker bundle (wrangler deploy --dry-run, nothing uploaded)
pnpm check:bundle-secrets             # canary scan: no secret or env file in the Worker bundle or static assets
pnpm check:expo-go                    # every native dependency of the app is part of Expo Go
pnpm --filter @zdravka/tokens check   # dist/native.ts matches tokens.css
pnpm --filter @zdravka/mobile run doctor   # expo-doctor + expo install --check

# Only with the author's yes (external):
pnpm --filter @zdravka/api exec wrangler deploy --env preview
cd apps/mobile && eas build --profile development -p android
```

## Conventions

- Code, comments, commits and docs in English; the app UI in Czech (i18n-ready).
- TypeScript strict, `noUncheckedIndexedAccess`, no `any`. zod at every boundary,
  on both sides of the wire (`packages/contracts`).
- Server: route handler = parse → authenticate → rate limit → `authorize()` →
  `server/**` function with `AuthContext` + transaction → DTO. One transaction per
  request via `withRequestContext` (sets `app.user_id` or `app.parent_link_id`).
  Prisma client per request. `$queryRaw` only as tagged templates.
- Database: snake_case, UUID keys (UUIDv7 from devices), `camp_id` on every
  user-data table, composite FKs to camp-scoped parents, timestamptz, RLS
  ENABLE + FORCE on every `public` table. New RLS/functions/triggers go into
  hand-written SQL inside Prisma migrations.
- Medical records are append-only: never UPDATE or DELETE `dose_events`,
  `diary_entries`, `submission_reviews`; corrections are new rows.
- Mobile: every write = local tables + outbox row in one SQLite transaction;
  the UI reads only from the local DB. Notification text never contains names or
  health details. No plaintext files with health data (BLOBs in SQLCipher).
- Mobile JS stays **Expo Go-compatible** (iOS runs only in Expo Go): only Expo
  SDK modules marked "Included in Expo Go", no custom native code. Build-time
  config plugins (SQLCipher, backups) apply to Android builds; the code detects
  their absence at runtime and never crashes on it.
- Never log tokens, names, health text, file contents or raw IPs.
- Secrets only in `.dev.vars` / `.env` (gitignored), `wrangler secret`, GitHub
  secrets, EAS credentials. `.example` files list names only.
- Conventional Commits; real dates only (never set or rewrite commit dates).
- Pin versions; Prisma stays on `^7` (Prisma 8 docs are a trap — use `/v7/` pages).

## Definition of done (per milestone)

Acceptance criteria met · typecheck, lint, unit, component, integration, e2e
and RLS isolation tests green · new behaviour tested · every designed state
built (empty, loading, offline, error) · accessibility checks pass (axe on web;
VoiceOver/TalkBack labels and actions on mobile) · performance checks of the
milestone recorded · threat-model items of the milestone verified · docs and
roadmap checkboxes updated · committed.

## Ownership

- **design-director** owns `docs/design/**` and `packages/tokens/src/styles/tokens.css`
  (this repo's `src/styles/tokens.css`). Others report token problems; they do not edit them.
- **engineer** owns all code, migrations, tests, CI and `docs/security/checklist.md`,
  `docs/perf/**`, and updates ADRs when a decision changes.
- **idea-architect** owns `docs/01-brief.md`, `docs/02-architecture.md`, `docs/adr/**`
  (initial), `docs/security/threat-model.md`, `docs/03-roadmap.md` (initial).
- The **author** owns accounts, secrets, spending, pushing and deploying; agents ask first.

## Never

- Never push, deploy, create cloud resources or spend money without the author's yes.
- Never apply migrations to Neon from a feature branch or a development session: they reach the
  `preview` branch only after a merge to `main` with green CI, through a separate release step.
- Never weaken a security control or a test to get green.
- Private planning notes stay outside the repository.
