# Zdravka

An offline-first phone app for the medic (*zdravotník*) of a Czech children's
camp. It covers:
- **Medication rounds** with reminders that ring in airplane mode.
- **Injuries and tick bites** on a body map.
- **Parents' questionnaires and declarations**, sent from a mobile web form
  into the medic's inbox.
- **A health report for every family** at the end of the camp.
- **A 6-month retention purge**, as Act 258/2000 Sb. requires.

It is built for two weeks in a forest with no signal.

> **All data in this project is fictional.** No real child's data is ever
> entered, seeded or shown. Zdravka is a portfolio project, not a medical
> device and not legal advice. The app's UI is in Czech; code and docs are in
> English.

**Live preview:** https://zdravka-preview.bohdan-herman.workers.dev. It hosts
the landing page with the parent-form demo, `/f`, `/r` and `/privacy`.
The phone app talks to the same API.

| *Dnes*: today's round, offline, with a possible double dose | Parent report `/r` (B3) | Parent form `/f` (B1) |
|---|---|---|
| ![Today screen, design prototype](docs/design/screenshots/today-android-dark.png) | ![Family report](docs/design/reviews/2026-12-09-m1-m7/verification/r-report-375-light.png) | ![Parent questionnaire, step 1](docs/design/reviews/2026-12-09-m1-m7/verification/f-step1-375-light.png) |

About the screenshots:
- The app screen is the design-system prototype the app was built from
  (`docs/design/screenshots/`).
- The web screenshots come from the built pages, captured during the M1–M7
  design review (`docs/design/reviews/2026-12-09-m1-m7/verification/`).

## The problem

The law makes the camp medic do four things:
- keep a health diary;
- hold every child's certificate and the guardians' infection-free
  declaration, signed no earlier than the day before departure;
- inform parents of every health problem;
- keep it all for 6 months.

Today this is a paper diary, a paper medication sheet and a spreadsheet. They
get wet, cannot remind anyone of anything, and cannot answer the parents'
question on the last day: "was anything wrong?". The full brief, with personas
and user stories US-01…US-24, is in [`docs/01-brief.md`](docs/01-brief.md).

## What it does

**Dnes (Today).** Medication rounds:
- Swipe right for *podáno* (given), left for *odmítnuto* (refused), long
  swipe for *není tu* (not here).
- Undo from the toast.
- Local reminders that ring offline.
- If two phones both record the same dose, a *Možná dvojitá dávka* (possible
  double dose) card appears until the medic resolves it.

**Děti (Children).** The child list:
- groups, search and sort;
- a child card with the diary, a body map of ticks and injuries, and
  documents.

**Records.** Ticks with day-3 and day-14 checks, injuries, illness, as-needed
medicines and parent contacts. The diary is append-only: a correction is a new
entry, and the original stays visible, struck through.

**Došlé (Inbox).** Parents' questionnaires and declarations:
- They arrive through a per-child link to the mobile web form `/f`.
- A departure board shows who is still missing a valid declaration.
- On Android, a push notification hints at new items.

**End of camp:**
- The medic publishes a report per family (`/r`). It is gated by the link
  and the child's birth date.
- A daily cron purges a camp 6 months after it ends.
- Phones wipe the camp too.

**Demo.** One tap creates a seeded demo camp, deleted after 7 days. The
landing page offers a Turnstile-protected parent-form demo.

## Stack and architecture

| Layer | Choice | Decision |
|---|---|---|
| Mobile | Expo SDK 58 (React Native, New Architecture), expo-router, Reanimated, FlashList, expo-sqlite with SQLCipher, Drizzle, expo-notifications | [ADR-0001](docs/adr/0001-mobile-framework-expo.md), [ADR-0012](docs/adr/0012-on-device-data-protection.md) |
| Web | Next.js 16 static export, React 19, Tailwind CSS 4: landing, `/f`, `/r`, `/privacy` | [ADR-0002](docs/adr/0002-hosting-one-worker-static-next-and-hono.md) |
| API | One Cloudflare Worker: Hono, Better Auth (anonymous device accounts + bearer), zod 4 contracts shared by app, web and API | [ADR-0002](docs/adr/0002-hosting-one-worker-static-next-and-hono.md), [ADR-0006](docs/adr/0006-auth-better-auth-device-accounts.md) |
| Data | Neon Postgres 18 (Frankfurt) through Hyperdrive, Prisma 7 with the `pg` adapter, row-level security as a second line | [ADR-0003](docs/adr/0003-database-neon-postgres.md), [ADR-0004](docs/adr/0004-data-access-prisma-and-rls.md), [ADR-0005](docs/adr/0005-migrations-ownership.md) |
| Files | R2 (EU jurisdiction), only through the Worker's binding | [ADR-0007](docs/adr/0007-file-storage-r2-through-worker.md) |
| Sync | Outbox + change log with cursors, append-only medical records, server-wins for single-writer rows | [ADR-0008](docs/adr/0008-offline-sync-protocol.md) |
| Notifications | Local round reminders on both platforms; remote push hint on Android via Expo Push → FCM | [ADR-0009](docs/adr/0009-notifications-local-and-push.md) |
| Builds | EAS Build (Android APK), iOS in Expo Go, GitHub Actions CI | [ADR-0010](docs/adr/0010-build-and-release-store-ready.md) |
| AI | None in the MVP; an opt-in idea for later | [ADR-0011](docs/adr/0011-ai-integration.md) |

```mermaid
flowchart LR
  subgraph Phone["Phone (Expo)"]
    UI[Screens] --> DB[(SQLite + SQLCipher)]
    DB --> OB[Outbox]
  end
  subgraph CF["Cloudflare"]
    W[Worker: Hono API + static Next pages]
    R2[(R2, EU)]
    HD[Hyperdrive]
  end
  Parent[Parent's browser] -->|"/f, /r"| W
  OB -->|"push / pull (bearer)"| W
  W --> HD --> PG[(Neon Postgres 18 + RLS)]
  W --> R2
  W -->|push hint| EXPO[Expo Push → FCM] --> Phone
```

The full architecture is in [`docs/02-architecture.md`](docs/02-architecture.md):
- the data model and who can do what;
- sync, the API surface and the NFRs;
- [§ 14, how this maps to AWS](docs/02-architecture.md#14-how-this-maps-to-aws).

## Offline-first

**On the phone:**
- Every write is one SQLite transaction: the local rows plus an outbox
  item.
- The UI reads only from the local database, so every medic and leader flow
  works without signal. The exceptions are creating a camp, inviting, and
  creating a parent link.
- Round reminders are scheduled on the phone and ring in airplane mode.

**Sync:**
- Pushes are idempotent per mutation id.
- Pulls page through a per-camp change log.
- Medical records (doses, diary entries, reviews) are append-only on both
  sides. The latest record of a slot wins, and an undo cancels only its own
  phone's record.

## Security

The target is OWASP ASVS 5.0 level 2.
[`docs/security/checklist.md`](docs/security/checklist.md) maps each control
to its code and tests.

**Threat model.** [`docs/security/threat-model.md`](docs/security/threat-model.md)
lists T-01…T-44, each mapped to a roadmap task.

**Defence in depth:**
- Every request runs in one transaction under a role that owns nothing.
- Row-level security is enabled and forced on every table, keyed on the
  request's user or parent link.
- A tenant-isolation suite proves, through the API and directly in SQL, that
  one user cannot read or change another camp's data.

**On the device:**
- SQLCipher encrypts the database on Android builds. The key is in the
  Keystore or Keychain.
- Documents are stored as BLOBs inside the encrypted database, never as
  plain files.
- An optional biometric lock.
- Notifications never contain names or health details.

**Parents:**
- A 256-bit link token, kept in the URL fragment; the server stores only its
  hash.
- The report also needs the child's birth date. It locks after 5 wrong dates
  in 24 hours or 10 in total.

**Abuse limits:**
- Rate limits per network and per user, plus daily quotas per network on
  sign-ups, camps and demos.
- Turnstile on the public demo.

**Reviews.** The M1–M7 security review, with its fixes, is in
[`docs/security/reviews/`](docs/security/reviews/); the design review is in
[`docs/design/reviews/`](docs/design/reviews/).

## Performance

Measured numbers live in [`docs/perf/`](docs/perf/):
- [M0 baseline](docs/perf/m0-baseline.md): preview health 80–105 ms round
  trip from Prague; anonymous sign-in 184–216 ms wall time.
- [Worker CPU per request](docs/perf/m1-cpu.md): the first query in a fresh
  isolate costs about 330 ms; warm requests take about 15–25 ms locally.
- [Mobile JS bundle](docs/perf/m8-bundle.md): the Hermes bundle against its
  6 MiB budget.

- [Load test](docs/perf/m8-load.md): k6 against the preview, 50 virtual
  phones and parent traffic for 5 minutes — 0 errors in 1,984 requests; the
  p95 latency targets for sync are not met yet (pull 354 ms and push 531 ms
  at the server, against 150 and 300 ms). Script in [`load/`](load/).

## Run it locally

You need Node 24, pnpm 12 (pinned in `package.json`) and Docker.

```sh
pnpm install                                        # also generates native tokens, the Prisma client, Worker types
cp .env.example .env && cp apps/api/.dev.vars.example apps/api/.dev.vars   # fill in the local values from the comments
pnpm db:up && pnpm db:deploy                        # Postgres 18 in Docker + migrations
pnpm dev:api                                        # API and web pages on http://localhost:8787
pnpm dev:mobile                                     # Expo; `pnpm --filter @zdravka/mobile start:go` for Expo Go
```

For the phone, set `EXPO_PUBLIC_API_BASE_URL` in `apps/mobile/.env` to your
Mac's LAN address, or to the preview URL. All commands are listed in
[`CLAUDE.md`](CLAUDE.md#commands).

## Tests and CI

```sh
pnpm lint && pnpm typecheck && pnpm format:check
pnpm test                       # unit (Vitest), API in workerd, mobile (jest-expo)
pnpm test:integration           # API in workerd against Docker Postgres as the app role (RLS on)
pnpm --filter @zdravka/web e2e  # Playwright: phone + desktop, axe, security headers
pnpm build                      # static export + Worker bundle (dry run, nothing uploaded)
```

**Test counts** at the end of M8 (all green):
- 166 unit tests;
- 50 API tests in workerd;
- 162 integration tests against Postgres 18, including the tenant-isolation
  suite and a CRUD and RLS matrix
  ([`docs/qa/crud-and-filters.md`](docs/qa/crud-and-filters.md));
- 305 mobile tests that run the app's own queries against a real SQLite
  database.

**CI** ([`.github/workflows/ci.yml`](.github/workflows/ci.yml)) has four
jobs:
1. Format, lint, types, unit and component tests, the token and Expo Go
   checks.
2. Migrations and integration tests against a Postgres 18 service.
3. The build:
   - a bundle canary scan for secrets;
   - the Hermes bundle budget.
4. gitleaks over the full history and a dependency audit.

CodeQL runs as its own workflow.

## Status and limits

**Done:**
- Milestones M0–M8 are complete. The k6 run on the preview passed on errors
  and missed the sync latency targets; tuning is next.
- The preview is deployed with M1–M8.
- Migrations are applied to the Neon `preview` branch.

**iOS** runs only in Expo Go, because there is no Apple Developer account.
In Expo Go, SQLCipher, the biometric lock, background tasks and remote push
are unavailable. The app detects this and still works.

**Android** is store-ready but not published on Google Play. The first APK
is on GitHub: [v0.1.0-preview.1](https://github.com/bohdan-herman/zdravka/releases/tag/v0.1.0-preview.1)
(147 MB, universal; it talks to the preview server). To install it, open the
APK on the phone and allow your browser to *install unknown apps*; the
SHA-256 is in the release notes. The full checks on both phones and the
Maestro flows are scheduled after M9, by the author's decision.

**M9 (optional)** ships to TestFlight, but only if the Apple account is
bought.

The roadmap, with what is done and what is deferred, is in
[`docs/03-roadmap.md`](docs/03-roadmap.md).

## How this was built

Three agents worked in sequence, and the author approved each gate:
1. **idea-architect** wrote the brief, the architecture, the ADRs, the threat
   model and the roadmap.
2. **design-director** wrote the design direction, the design system and the
   screen specs, with prototypes.
3. **engineer** wrote the code, tests, CI and the security and performance
   work.

The author's own decisions are recorded in the ADRs and the roadmap. They
include the platform choices, Expo Go for iOS, build-then-verify for M1–M7,
and the raised bundle budget.
