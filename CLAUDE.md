# Zdravka — project memory

Offline-first phone app for the medic of a children's camp (Czech law: Act
258/2000 Sb.). Medication rounds with on-device reminders, injuries and tick
bites on a body map, parents' questionnaires and declarations arriving in an
inbox from a mobile-web form, a health report per family, and a 6-month
retention purge. A portfolio project focused on a shipped-quality,
offline-first mobile app.

**All data is fictional. Never enter, seed or commit real personal or health data.**

## Status

Stage: architecture approved by the author (2026-12-08; full scope, ~16.5
engineer-days ≈ 3.5 weeks). Next: design-director, then M0.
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
- `docs/infra/cloudflare.md` — Cloudflare setup, free-tier budget; config in `apps/api/wrangler.jsonc`
- `docs/03-roadmap.md` — milestones M0…M9, estimate, manual tasks per milestone
- `docs/design/**` — design direction, system, components, screens (design-director)

## Commands

Planned; the engineer replaces this list with real commands in M0.

```
pnpm install
docker compose up -d                 # local Postgres 18
pnpm db:migrate                      # prisma migrate dev (owner URL from .env)
pnpm dev:api                         # wrangler dev → http://localhost:8787 (API + static web)
pnpm dev:mobile                      # expo start --dev-client
pnpm test                            # unit + component + integration
pnpm test:e2e                        # Playwright (web)
pnpm lint && pnpm typecheck
eas build --profile apk -p android   # release APK (author's Expo login)
npx expo start                       # iPhone: Expo Go, signed in to the same Expo account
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
- Never weaken a security control or a test to get green.
- Private planning notes stay outside the repository.
