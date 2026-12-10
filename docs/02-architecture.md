# Zdravka — architecture

> Stage: ARCHITECT · Date: 2026-12-08 · Status: accepted by the author at the
> architecture gate (2026-12-08).
> Read with [`01-brief.md`](01-brief.md), the ADRs in [`adr/`](adr/), the
> [threat model](security/threat-model.md) and the
> [Cloudflare plan](infra/cloudflare.md). Versions and limits were checked
> against official pages on 2026-12-08; the links are in the ADRs.

## 0. Decisions at a glance

| Concern | Decision | ADR |
|---|---|---|
| Mobile | **Expo SDK 58** (React Native 0.88, New Architecture, expo-router), one codebase: **Android** as EAS-built APKs with every feature; **iOS only in Expo Go** on the author's iPhone (Expo Go-compatible JS, no custom native code) | [0001](adr/0001-mobile-framework-expo.md) |
| Web + API hosting | **One Cloudflare Worker**: a Hono JSON API under `/api/*` plus a **Next.js 16 static export** served as Workers Static Assets (landing, parent form, parent report, privacy policy). No SSR, so no OpenNext in the MVP | [0002](adr/0002-hosting-one-worker-static-next-and-hono.md) |
| Database | **Neon Postgres** (Frankfurt), one project, branches for preview. Supabase is not used (user decision) | [0003](adr/0003-database-neon-postgres.md) |
| Data access | **Prisma 7** (`prisma-client` generator, `@prisma/adapter-pg`) over **Hyperdrive**. Application-layer authorisation is the primary guard; **RLS is the second line**, enforced per request through transaction-local settings and a non-bypass role | [0004](adr/0004-data-access-prisma-and-rls.md) |
| Migrations | Prisma Migrate owns DDL; RLS, grants, functions and triggers are hand-written SQL in the same migrations | [0005](adr/0005-migrations-ownership.md) |
| Auth | **Better Auth, self-hosted in the Worker**: anonymous device accounts (no e-mail, no password), bearer sessions, QR invites; parents use capability links | [0006](adr/0006-auth-better-auth-device-accounts.md) |
| Files | **R2 through the Worker** (binding, no S3 keys); EU jurisdiction bucket; on the device, documents live only as BLOBs inside the encrypted local DB | [0007](adr/0007-file-storage-r2-through-worker.md) |
| Offline sync | **Hand-written protocol**: device outbox with idempotent mutations → server; per-camp ordered change log (triggers) → devices. Append-only diary and doses; single-writer mutable records with version checks | [0008](adr/0008-offline-sync-protocol.md) |
| Notifications | **Local notifications** for medication rounds on both platforms (rolling 48 h window); **remote push on Android only** via Expo Push Service → FCM. iOS remote push needs the paid Apple programme | [0009](adr/0009-notifications-local-and-push.md) |
| Build and release | **EAS Build (Free)**: signed Android APK (GitHub Release + EAS internal link) and store-ready `production` profiles; **no iOS build** (no Xcode, no paid Apple account) — iOS is shown as a screen recording from Expo Go; no store publication in the MVP | [0010](adr/0010-build-and-release-store-ready.md) |
| AI | None in the MVP | [0011](adr/0011-ai-integration.md) |
| On-device protection | SQLCipher via `expo-sqlite` in Android builds, key in the Keystore, biometric gate, blurred app switcher, no Android backup; **Expo Go on iOS runs a detected, unencrypted, demo-only mode** | [0012](adr/0012-on-device-data-protection.md) |

**Signature choices** (the two things a reviewer should remember): the
offline sync protocol with an append-only medical record and a per-camp
ordered change log, and the on-device medication scheduler that works in
airplane mode within the iOS 64-notification budget. Everything else is
deliberately boring.

## 1. System context

```mermaid
flowchart LR
  medic(["Camp medic<br/>(Expo app, iOS/Android)"])
  leader(["Group leader<br/>(Expo app)"])
  parent(["Parent<br/>(phone browser)"])
  reviewer(["Portfolio reviewer<br/>(browser, APK, video)"])
  Z["Zdravka<br/>Cloudflare Worker + Neon + R2"]
  push["Expo Push Service → FCM<br/>(Android only)"]
  eas["Expo EAS Build<br/>(CI builds, signing)"]

  medic <-- "sync when online" --> Z
  leader <-- "sync when online" --> Z
  parent -- "questionnaire, declaration,<br/>report (link)" --> Z
  reviewer -- "landing, demo form" --> Z
  Z -- "new inbox item, sync hint" --> push --> medic
  eas -. "Android APK" .-> reviewer
```

## 2. Containers

```mermaid
flowchart TB
  subgraph device["Phone (medic / leader)"]
    app["Expo app<br/>expo-router · Reanimated · Gesture Handler"]
    ldb[("SQLCipher DB<br/>expo-sqlite + Drizzle")]
    notif["OS notification scheduler<br/>(expo-notifications)"]
    keys["Keychain / Keystore<br/>(expo-secure-store)"]
    app --- ldb
    app --- notif
    app --- keys
  end

  subgraph browser["Parent's phone browser"]
    web["Next.js 16 static pages<br/>/f (form) · /r (report) · / · /privacy"]
  end

  subgraph cf["Cloudflare (Worker 'zdravka')"]
    assets["Static Assets<br/>(apps/web/out)"]
    api["Hono API /api/v1<br/>+ Better Auth /api/auth"]
    cron["scheduled() — 1 Cron Trigger"]
    hd["Hyperdrive<br/>(pooling, caching off)"]
    rl["Rate Limiting bindings"]
    r2[("R2 bucket zdravka-files<br/>EU jurisdiction")]
  end

  neon[("Neon Postgres 18<br/>aws-eu-central-1")]
  expo["Expo Push API"]
  fcm["FCM"]

  app -- "HTTPS JSON, Bearer" --> api
  web -- "fetch /api/v1/parent/*" --> api
  browser -- "GET static" --> assets
  api --> rl
  api --> hd --> neon
  cron --> hd
  api --> r2
  cron --> r2
  api -- "waitUntil" --> expo --> fcm --> app
```

## 3. Runtime topology

```mermaid
flowchart LR
  subgraph edge["Cloudflare edge (nearest PoP)"]
    direction TB
    req["Request"] --> route{"path?"}
    route -- "/api/*  (run_worker_first)" --> worker["Worker: Hono router<br/>auth → zod → rate limit → handler"]
    route -- "everything else" --> static["Static asset<br/>(free, no Worker invocation)"]
    sched["Cron 02:00 UTC"] --> jobs["Job runner<br/>purge · demo cleanup · compaction · pruning"]
  end
  worker -- "pg over Hyperdrive<br/>(one tx per request)" --> pg[("Neon primary<br/>Frankfurt, scale-to-zero 5 min")]
  jobs --> pg
  worker -- "R2 binding get/put" --> files[("R2 (EU)")]
  jobs -- "list/delete prefix" --> files
  worker -- "POST /push/send" --> expopush["exp.host"] --> fcm2["FCM → Android"]
  apns["APNs (later, needs paid Apple account)"]:::later
  expopush -.-> apns
  classDef later stroke-dasharray: 5 5
```

Facts the topology depends on (links in [ADR-0002](adr/0002-hosting-one-worker-static-next-and-hono.md)
and [`infra/cloudflare.md`](infra/cloudflare.md)):

- Static asset requests are free and do not invoke the Worker; `/api/*` runs
  the Worker first.
- The account is on **Workers Paid** ($5/month): 30 s default CPU per request,
  10 M requests and 30 M CPU-ms per month included, 10,000 subrequests,
  unlimited Hyperdrive queries. (Free would be 10 ms CPU and 100,000 requests a
  day.) The bundle limit is 64 MiB uncompressed on both plans (changed
  2026-09-04).
- Hyperdrive pools in transaction mode, so transaction-local settings are safe;
  its query cache is **disabled** for this app because sync reads must see the
  previous write.
- Neon Free scales to zero after 5 minutes and is not paused for inactivity, so
  no keep-alive cron is needed. The first query after idle pays a cold start of
  a few hundred milliseconds.

## 4. Module boundaries and folder layout

A pnpm workspace. Every app is thin at its edges; shared logic is in packages
with no platform dependencies.

```
.
├── apps/
│   ├── mobile/                      Expo app (medic, leader)
│   │   ├── app/                     expo-router routes only — thin
│   │   ├── src/
│   │   │   ├── features/
│   │   │   │   ├── today/           rounds, follow-ups, alerts
│   │   │   │   ├── children/        list, child card, critical strip
│   │   │   │   ├── diary/           entry composer, body map, timeline
│   │   │   │   ├── medication/      plans, dose recording
│   │   │   │   ├── inbox/           parent submissions, triage, departure board
│   │   │   │   ├── documents/       capture, viewer
│   │   │   │   ├── camp/            create, invite (QR), members, settings
│   │   │   │   └── demo/            demo camp entry
│   │   │   ├── local-db/            SQLCipher open, Drizzle schema + migrations, repositories
│   │   │   ├── sync/                outbox, push/pull loop, apply, conflicts, connectivity
│   │   │   ├── notifications/       round scheduler (rolling window), push registration
│   │   │   ├── security/            key management, biometric gate, privacy cover
│   │   │   ├── api/                 typed client over packages/contracts
│   │   │   └── ui/                  primitives built only on design tokens
│   │   ├── app.config.ts            config plugins (sqlite SQLCipher, notifications, …)
│   │   └── eas.json                 build profiles
│   ├── web/                         Next.js 16, output: 'export'
│   │   └── src/
│   │       ├── app/                 /, /f, /r, /privacy, /demo — routes only
│   │       ├── features/            parent-form, report, landing
│   │       └── lib/                 api client, draft storage, image compression
│   └── api/                         Cloudflare Worker
│       ├── src/
│       │   ├── index.ts             fetch (Hono) + scheduled
│       │   ├── routes/              thin handlers: parse → authorise → call server → map
│       │   ├── server/              data access layer (the only code that touches Prisma)
│       │   │   ├── db/              Prisma client per request, withRequestContext(tx)
│       │   │   ├── auth/            Better Auth instance, session → AuthContext, policies
│       │   │   ├── sync/            pull, push, mutation handlers
│       │   │   ├── parents/         link lookup, submissions, report DTO
│       │   │   ├── files/           R2 put/get, validation
│       │   │   ├── push/            Expo push client
│       │   │   ├── jobs/            purge, demo cleanup, compaction
│       │   │   └── security/        rate limits, Turnstile, hashing, headers
│       │   └── generated/prisma/    Prisma client output (gitignored)
│       └── wrangler.jsonc
├── packages/
│   ├── contracts/                   zod schemas + inferred types for every API and sync payload
│   ├── domain/                      pure TS: schedule expansion (time zones, DST), round grouping,
│   │                                slot state + double-dose detection, tick follow-ups,
│   │                                declaration validity, body-map regions, retention dates,
│   │                                demo camp generator (seeded)
│   └── tokens/
│       ├── src/styles/tokens.css    design tokens (owned by design-director) — Tailwind 4 @theme
│       └── scripts/build-native.ts  generates typed RN tokens (hex colours, numbers) from tokens.css
├── prisma/
│   ├── schema.prisma
│   └── migrations/
├── prisma7.config.ts                Prisma 7 CLI config (datasource URL, migrations path, seed)
├── db/rls.sql                       draft RLS, roles, functions, triggers → becomes migrations in M0/M1
└── docs/
```

Rules:

- `packages/domain` and `packages/contracts` import nothing platform-specific.
  The same functions run on the device, in the Worker and in tests.
- Only `apps/api/src/server/**` talks to Prisma. Route handlers never do.
- Every server function takes an `AuthContext` and a transaction client, checks
  the policy, and returns DTOs from `packages/contracts`, never Prisma rows.
- The mobile app never uses a value from the server without parsing it with
  the shared zod contract.
- Design tokens: `packages/tokens/src/styles/tokens.css` is this repository's
  `src/styles/tokens.css`. The web imports it directly; the mobile app uses
  the generated `packages/tokens/dist/native.ts`.

## 5. Data model

Postgres schemas: `public` (application data, RLS forced on every table),
`auth` (Better Auth tables, reachable only by the API role), `app` (helper
functions; no tables Prisma manages except the counter). The authoritative
draft is [`prisma/schema.prisma`](../prisma/schema.prisma) plus
[`db/rls.sql`](../db/rls.sql).

```mermaid
erDiagram
  AUTH_USERS ||--|| PROFILES : "same id"
  AUTH_USERS ||--o{ AUTH_SESSIONS : has
  PROFILES ||--o{ CAMP_MEMBERS : "is member"
  PROFILES ||--o{ DEVICES : owns
  CAMPS ||--o{ CAMP_MEMBERS : has
  CAMPS ||--|| CAMP_SYNC_COUNTERS : "ordered by"
  CAMPS ||--o{ CAMP_INVITES : issues
  CAMPS ||--o{ CHILDREN : has
  CAMPS ||--o{ SYNC_CHANGES : "change log"
  CAMPS ||--o{ AUDIT_EVENTS : logs
  CHILDREN ||--o{ MEDICATION_PLANS : has
  MEDICATION_PLANS ||--o{ DOSE_EVENTS : "recorded as"
  CHILDREN ||--o{ DIARY_ENTRIES : has
  DIARY_ENTRIES |o--o{ DIARY_ENTRIES : "supersedes / follows up"
  CHILDREN ||--o{ PARENT_LINKS : "reached by"
  PARENT_LINKS ||--o{ PARENT_SUBMISSIONS : sends
  PARENT_SUBMISSIONS ||--o{ SUBMISSION_REVIEWS : "triaged by"
  CHILDREN ||--o{ CHILD_DOCUMENTS : has

  CAMPS {
    uuid id PK
    text name
    date starts_on "departure day"
    date ends_on
    text timezone
    date purge_after "ends_on + 6 months"
    bool is_demo
    timestamptz reports_published_at
    int version
  }
  CHILDREN {
    uuid id PK "client UUIDv7"
    uuid camp_id FK
    text first_name
    text last_name
    date birth_date
    text allergies
    text insurer_code
    int version
  }
  DOSE_EVENTS {
    uuid id PK "append-only"
    uuid camp_id FK
    uuid plan_id FK
    timestamptz slot_at "null for PRN"
    enum status "given|refused|absent|skipped"
    timestamptz recorded_at "device clock"
    timestamptz received_at "server clock"
    uuid recorded_by FK
  }
  DIARY_ENTRIES {
    uuid id PK "append-only"
    uuid camp_id FK
    uuid child_id FK
    enum kind
    timestamptz occurred_at
    enum body_view "front|back"
    real body_x "0..1"
    real body_y "0..1"
    uuid supersedes_id FK
    uuid follow_up_of_id FK
    jsonb data "zod-validated per kind"
  }
  SYNC_CHANGES {
    uuid camp_id PK
    bigint seq PK "per camp, gap-free in commit order"
    enum entity
    uuid row_id
    enum op "upsert|delete"
    enum audience "all|medic"
    jsonb payload
  }
```

Integrity choices:

- **Composite foreign keys** `(camp_id, child_id) → children(camp_id, id)` (and
  the same for plans) make it impossible for a row to point at another camp's
  child, whatever the application does.
- **Client-generated UUIDv7** ids for everything a device creates (time-ordered,
  index-friendly, never sequential in URLs); server-generated rows use
  `gen_random_uuid()`.
- **Append-only** `dose_events`, `diary_entries`, `submission_reviews`: no
  UPDATE or DELETE policy, plus a trigger that rejects UPDATE always and DELETE
  outside the purge function.
- `camps.purge_after` is computed by the application (`ends_on` + 6 calendar
  months in `packages/domain`) and checked by a constraint (`>= ends_on`).
- Money: none. Coordinates on the body map are `real` (0–1), not money.

Hot query patterns and their indexes (all in the Prisma schema):

| Pattern | Index |
|---|---|
| Pull: `sync_changes where camp_id = ? and seq > ? order by seq limit 500` | PK `(camp_id, seq)` |
| Compaction: latest change per `(camp_id, entity, row_id)` | `(camp_id, entity, row_id, seq)` |
| Membership check on every request | unique `(camp_id, user_id)` + `(user_id)` |
| Session lookup | unique `auth.sessions.token` |
| Parent link lookup by token hash | unique `parent_links.token_hash` |
| Child timeline | `diary_entries (camp_id, child_id, occurred_at desc)`, `dose_events (camp_id, child_id, slot_at)` |
| Slot state for a plan | `dose_events (plan_id, slot_at)` |
| Inbox | `parent_submissions (camp_id, submitted_at desc)` |
| Departure board | `parent_submissions (camp_id, kind, child_id)` |
| Purge candidates | `camps (purge_after)` |
| Idempotent push | PK `applied_mutations (mutation_id)`, `(created_at)` for pruning |

## 6. Authentication and authorisation

### Identities

| Actor | Credential | Where it lives |
|---|---|---|
| Medic, leader | Better Auth **anonymous** account + bearer session token (60-day sliding expiry) | Token in `expo-secure-store` (`WHEN_UNLOCKED_THIS_DEVICE_ONLY`) |
| Parent | **Capability link**: 256-bit random token in the URL fragment `#t=…`; only its SHA-256 is stored | Parent's browser; never in server logs (fragments are not sent) |
| Parent viewing the report | Link **plus** the child's birth date | Checked server-side, rate-limited |
| Reviewer (demo) | Anonymous account, demo camp | Same as medic |
| Cron jobs | No user; run inside `scheduled()` | Call narrowly scoped `SECURITY DEFINER` functions |

There is **no service-role key** in this system. The Worker connects as
`zdravka_app`, a login role without `BYPASSRLS` that owns no tables. The owner
role (`neondb_owner`) is used only by Prisma Migrate from a developer machine
or CI, never at runtime.

### Who can do what

| Action | Medic | Leader | Parent link | Anonymous, no camp |
|---|---|---|---|---|
| Create a camp, run the demo | ✓ | ✓ | – | ✓ |
| Read children (critical strip), plans, diary, doses | ✓ | ✓ | own child, report only | – |
| Record a dose, append a diary entry | ✓ | ✓ | – | – |
| Create or edit a child, a plan; correct the camp | ✓ | – | – | – |
| Invite / revoke members, parent links | ✓ | – | – | – |
| Read inbox, triage submissions | ✓ | – | – | – |
| Read documents (files) | ✓ | – | own uploads | – |
| Submit questionnaire / declaration / update | – | – | own child | – |
| Publish reports, close the camp | ✓ | – | – | – |
| Read the report | ✓ | ✓ | own child + birth date, after publish | – |

### Where it is enforced

1. **Worker, application layer (primary).** Every route: authenticate (Better
   Auth session or parent link) → zod-parse → rate limit → `authorize(ctx,
   action, resource)` in `server/auth/policies.ts` (deny by default) → data
   layer. A request without a resolved actor never opens a transaction.
2. **Postgres RLS (second line).** Each request runs in one transaction that
   first calls `set_config('app.user_id', …, true)` *or*
   `set_config('app.parent_link_id', …, true)`. Policies call `SECURITY
   DEFINER` helpers (`app.member_camp_ids()`, `app.medic_camp_ids()`,
   `app.parent_scope()`) with a fixed `search_path`. Tables have `FORCE ROW
   LEVEL SECURITY`. A bug that forgets a `where camp_id = …` returns nothing
   instead of another camp's data. Limitation, stated honestly: the setting is
   chosen by the Worker, so RLS protects against application bugs, not against
   a compromised Worker.
3. **Database constraints.** Composite foreign keys, append-only triggers,
   check constraints.
4. **Device.** UI hides what a role cannot do. This is convenience, not
   security; the server rejects it anyway.

## 7. Offline sync (summary)

Full design and alternatives in [ADR-0008](adr/0008-offline-sync-protocol.md).

- **Device → server (push).** Every local write happens in one SQLite
  transaction together with an **outbox** row carrying a `mutationId`. The
  sync loop sends the outbox in order, up to 100 mutations per request.
  The server applies each mutation inside a savepoint of one transaction,
  records the result in `applied_mutations`, and answers per mutation:
  `applied`, `duplicate`, `conflict` (with the current server row) or
  `rejected` (with a code). Retries are safe: entities have client UUIDs and
  results are stored per `mutationId`.
- **Server → device (pull).** Triggers on every synced table append a row to
  `sync_changes` with a **per-camp sequence number** taken from
  `app.camp_sync_counters` under a row lock, so sequence order equals commit
  order inside a camp. The device asks for `seq > cursor`, applies a page in
  one SQLite transaction and moves its cursor. Rows with pending local
  mutations are not overwritten until the push result is known.
- **Conflicts.** Append-only records never conflict; two offline devices simply
  both add entries. Mutable records (child, plan, camp) are single-writer
  (medic only) and carry a `version`; a stale write returns `conflict`, the
  server row wins and the device keeps the rejected edit in *Sync problems* for
  the medic to re-apply. Two *given* records for the same dose slot are a
  **safety conflict**, surfaced as a red card, never merged silently.
- **When.** On app start, on foreground, when connectivity returns, after
  every local write (debounced 2 s), every 15 s while the app is in the
  foreground and online, and on an Android push hint. No background polling.
- **Realtime.** None in the MVP. Foreground polling plus the Android push hint
  give "within seconds" in the demo. A Durable Object WebSocket per camp is the
  *later* upgrade path.

## 8. Key flows

### 8.1 A dose recorded offline reaches the other phone

```mermaid
sequenceDiagram
  autonumber
  actor T as Tereza (medic)
  participant A as App A (SQLCipher)
  participant W as Worker /api/v1
  participant P as Postgres (Neon)
  participant X as Expo Push → FCM
  participant B as App B (leader)
  T->>A: swipe "given" (airplane mode)
  A->>A: one SQLite tx: insert dose_event (UUIDv7) + outbox row
  A-->>T: haptic + ring fills (< 100 ms)
  Note over A: connectivity returns
  A->>W: POST /api/v1/sync/push {campId, deviceId, mutations[]}
  W->>W: Bearer session → AuthContext · zod · rate limit
  W->>P: BEGIN · set_config('app.user_id')
  loop each mutation (savepoint)
    W->>P: policy check · INSERT … ON CONFLICT (id) DO NOTHING
    P->>P: trigger: lock camp counter, seq+1, insert sync_changes
  end
  W->>P: INSERT applied_mutations · COMMIT
  W-->>A: results[]
  A->>A: delete acknowledged outbox rows
  W--)X: waitUntil: data-only "sync" hint to the camp's other Android devices
  X--)B: hint (best effort)
  B->>W: GET /api/v1/sync/pull?campId&cursor=n
  W->>P: SELECT sync_changes WHERE camp_id AND seq > n ORDER BY seq LIMIT 500
  W-->>B: changes[], nextCursor
  B->>B: one SQLite tx: upsert rows, advance cursor
  B->>B: recompute slot state · reschedule round notifications
```

### 8.2 A parent's declaration lands in the medic's inbox

```mermaid
sequenceDiagram
  autonumber
  actor Pa as Parent (phone browser)
  participant S as Static page /f
  participant W as Worker
  participant P as Postgres
  participant R as R2
  participant X as Expo Push → FCM
  participant M as Medic app (Android)
  Pa->>S: open https://…/f#t=TOKEN
  S->>W: GET /api/v1/parent/context  (Authorization: ParentLink TOKEN)
  W->>P: app.parent_scope(sha256(TOKEN)) → camp, child, phase
  W-->>S: child first name, camp dates, what is open
  Pa->>S: draw signature, type name, tick statements, submit
  S->>W: POST /api/v1/parent/documents {clientDocumentId, kind, size, sha256}
  S->>W: PUT /api/v1/files/{documentId}  (PNG bytes)
  W->>R: put camps/{camp}/children/{child}/{documentId}
  S->>W: POST /api/v1/parent/submissions {clientSubmissionId, kind: declaration, …}
  W->>P: tx · set_config('app.parent_link_id') · date rule · INSERT (idempotent)
  P->>P: trigger → sync_changes (audience = medic)
  W-->>S: 201 {submissionId}
  W--)X: waitUntil: "Došlé: 1 nové" to the camp's medic devices
  X--)M: notification (no names, no health data)
  M->>W: GET /api/v1/sync/pull → submission appears unread in Došlé
```

### 8.3 Round reminders in airplane mode

```mermaid
sequenceDiagram
  autonumber
  participant App as App (any trigger)
  participant D as packages/domain
  participant L as Local DB
  participant N as expo-notifications (OS)
  Note over App: triggers: start · foreground · sync applied · plan changed · dose recorded · background task (Android build only)
  App->>L: active plans, dose events, camp time zone, device reminder setting
  App->>D: expandSlots(plans, now, now + 48 h, tz) → groupIntoRounds()
  D-->>App: rounds [{at, childCount, openSlots}]
  App->>L: currently scheduled ids (notification_schedule)
  App->>N: cancel rounds that are done or gone
  App->>N: schedule new rounds, id "round:{camp}:{instant}", max 48
  App->>N: schedule "Otevřete Zdravku" at window end − 2 h (safety net)
  App->>L: store the scheduled set
```

The 48-request budget leaves room under iOS's limit of 64 pending local
notifications for re-reminders (*not here*) and tick checks. Android 14+ denies
exact alarms by default; the app explains and asks for `SCHEDULE_EXACT_ALARM`,
and falls back to inexact delivery with a visible warning if refused.

### 8.4 Retention purge (cron)

```mermaid
sequenceDiagram
  autonumber
  participant C as scheduled() 02:00 UTC
  participant P as Postgres
  participant R as R2
  C->>P: select app.camps_due_for_purge(10)  — retention due or demo expired
  loop each camp
    C->>R: list prefix camps/{id}/ → delete in batches (idempotent)
    C->>P: select app.purge_camp(id)  — SECURITY DEFINER: delete cascade, write purge_log
  end
  C->>P: select app.housekeeping()  — compact change log, prune mutations, invites, sessions
```

Re-running a half-finished purge is safe: deleting missing R2 keys succeeds and
`app.purge_camp` is a no-op for a missing camp. The device side: on `410 Gone`
for a camp, the app wipes that camp locally.

## 9. API surface

All JSON, all under `/api/v1`, all request and response bodies defined in
`packages/contracts` with zod 4 and parsed on both sides. Errors are
`{ error: { code, message } }` with stable codes; no stack traces. Mutating
endpoints require `Content-Type: application/json` and, for browser callers,
an `Origin` equal to the app origin.

### Auth (Better Auth, mounted at `/api/auth/*`)

| Endpoint | Purpose |
|---|---|
| `POST /api/auth/sign-in/anonymous` | Create a device account; returns a bearer token (`set-auth-token` header) |
| `GET /api/auth/list-sessions` · `POST /api/auth/revoke-session` · `POST /api/auth/sign-out` | Device sessions |
| `POST /api/auth/delete-user` | Account deletion (US-22), guarded by a hook that refuses if the user is the last medic of an open camp |

### Application (`/api/v1`)

| Method and path | Actor | Contract (sketch) |
|---|---|---|
| `PUT /me/profile` | member | `{ displayName: z.string().trim().min(1).max(60) }` |
| `PUT /devices/{deviceId}` | member | `{ platform: z.enum(['ios','android']), appVersion: z.string().max(20), pushToken: z.string().max(200).nullable() }` |
| `POST /camps` | any session | `{ id: uuid, name: z.string().min(2).max(80), startsOn: z.iso.date(), endsOn: z.iso.date(), timezone: z.string().default('Europe/Prague') }` refined `endsOn >= startsOn`, length ≤ 60 days |
| `POST /camps/{campId}/invites` | medic | `{ role: z.enum(['leader','medic']) }` → `{ token, expiresAt }` (shown as QR) |
| `POST /invites/redeem` | any session | `{ token: z.string().length(43) }` → `{ campId, role }` |
| `PATCH /camps/{campId}/members/{memberId}` | medic | `{ role?: …, revoked?: z.literal(true) }` |
| `POST /camps/{campId}/parent-links` | medic | `{ childId: uuid }` → `{ url }` (old link for that child is revoked) |
| `POST /camps/{campId}/parent-links/{linkId}/revoke` | medic | `{}` |
| `GET /sync/pull` | member | query `{ campId: uuid, cursor: z.coerce.number().int().min(0), limit: z.coerce.number().int().min(1).max(500).default(500) }` → `{ changes: Change[], nextCursor, hasMore, serverTime }` |
| `POST /sync/push` | member | `{ campId: uuid, deviceId: uuid, mutations: z.array(Mutation).min(1).max(100) }` → `{ results: MutationResult[] }` |
| `PUT /files/{documentId}` | medic or parent link | raw body; headers `content-type` ∈ {image/jpeg, image/png, application/pdf}, `content-length` ≤ 8 MiB, `x-content-sha256` |
| `GET /files/{documentId}` | medic, parent (own uploads) | streams bytes; `Cache-Control: private, no-store`; audit event |
| `POST /demo/camps` | any session | `{}` → `{ campId }` (rate-limited, daily cap) |
| `GET /parent/context` | parent link | → `{ child: { firstName }, camp: { name, startsOn, endsOn }, open: { questionnaire, declaration, report } }` |
| `POST /parent/documents` | parent link | `{ clientDocumentId: uuid, kind: z.enum(['health_certificate','insurance_card','declaration_signature','other']), contentType, byteSize, sha256 }` |
| `POST /parent/submissions` | parent link | `{ clientSubmissionId: uuid, kind, payload }` — discriminated by kind (below) |
| `POST /parent/report` | parent link | `{ birthDate: z.iso.date() }` → `ReportDto` (after publish; POST so the date is not in a URL) |
| `POST /public/demo-parent-link` | anyone | `{ turnstileToken: z.string().max(2048) }` → `{ url }` |
| `GET /health` | anyone | `{ ok: true, version }` |

Sync contracts (sketch):

```ts
// packages/contracts/src/sync.ts
const Uuid = z.uuid();
const Instant = z.iso.datetime({ offset: true });

export const BodyPoint = z.object({
  view: z.enum(['front', 'back']),
  x: z.number().min(0).max(1),
  y: z.number().min(0).max(1),
});

const EntryBase = z.object({
  id: Uuid, campId: Uuid, childId: Uuid,
  occurredAt: Instant, recordedAt: Instant,
  summary: z.string().trim().min(1).max(140),
  details: z.string().max(4000).optional(),
  supersedesId: Uuid.optional(),
  parentVisible: z.boolean().default(true),
});

export const DiaryEntryInput = z.discriminatedUnion('kind', [
  EntryBase.extend({ kind: z.literal('tick'), bodyPoint: BodyPoint,
    data: z.object({ removedWhole: z.boolean(), removedAt: Instant.optional() }) }),
  EntryBase.extend({ kind: z.literal('follow_up'), followUpOfId: Uuid,
    data: z.object({ check: z.enum(['day3', 'day14']), finding: z.enum(['ok', 'redness', 'fever', 'other']) }) }),
  EntryBase.extend({ kind: z.literal('injury'), bodyPoint: BodyPoint.optional(),
    data: z.object({ treatment: z.string().max(500).optional() }) }),
  EntryBase.extend({ kind: z.literal('illness'),
    data: z.object({ temperatureC: z.number().min(34).max(43).optional() }) }),
  EntryBase.extend({ kind: z.literal('prn_medication'),
    data: z.object({ planId: Uuid, dose: z.string().max(100) }) }),
  EntryBase.extend({ kind: z.literal('dose_review'), resolvesDoseEventId: Uuid,
    data: z.object({ outcome: z.enum(['one_dose_given', 'two_doses_given', 'unclear']) }) }),
  EntryBase.extend({ kind: z.enum(['observation', 'parent_contact']), data: z.object({}) }),
]);

export const DoseEventInput = z.object({
  id: Uuid, campId: Uuid, planId: Uuid, childId: Uuid,
  slotAt: Instant.nullable(),                 // null = PRN
  status: z.enum(['given', 'refused', 'absent', 'skipped']),
  note: z.string().max(500).optional(),
  recordedAt: Instant,
}).strict();

export const Mutation = z.discriminatedUnion('type', [
  z.object({ type: z.literal('dose.record'), mutationId: Uuid, dose: DoseEventInput }),
  z.object({ type: z.literal('diary.append'), mutationId: Uuid, entry: DiaryEntryInput }),
  z.object({ type: z.literal('child.upsert'), mutationId: Uuid, baseVersion: z.number().int().nullable(), child: ChildInput }),
  z.object({ type: z.literal('plan.upsert'), mutationId: Uuid, baseVersion: z.number().int().nullable(), plan: PlanInput }),
  z.object({ type: z.literal('submission.review'), mutationId: Uuid, review: ReviewInput }),
  z.object({ type: z.literal('document.register'), mutationId: Uuid, document: DocumentInput }),
  z.object({ type: z.literal('document.delete'), mutationId: Uuid, documentId: Uuid, baseVersion: z.number().int() }),
  z.object({ type: z.literal('camp.update'), mutationId: Uuid, baseVersion: z.number().int(), camp: CampPatch }),
]);

export const MutationResult = z.discriminatedUnion('status', [
  z.object({ mutationId: Uuid, status: z.literal('applied'), version: z.number().int().optional() }),
  z.object({ mutationId: Uuid, status: z.literal('duplicate') }),
  z.object({ mutationId: Uuid, status: z.literal('conflict'), current: z.unknown() }), // parsed per entity on the device
  z.object({ mutationId: Uuid, status: z.literal('rejected'),
    code: z.enum(['forbidden', 'invalid', 'not_found', 'camp_closed', 'id_taken']) }),
]);
```

Parent submission payloads (sketch):

```ts
const TimeOfDay = z.string().regex(/^([01]\d|2[0-3]):[0-5]\d$/);
const InsurerCode = z.enum(['111', '201', '205', '207', '209', '211', '213']);

export const QuestionnairePayload = z.object({
  schemaVersion: z.literal(1),
  guardian: z.object({ name: z.string().trim().min(2).max(100), phone: z.string().regex(/^\+?[0-9 ]{9,16}$/) }),
  insurerCode: InsurerCode,
  allergies: z.string().max(1000),
  conditions: z.string().max(1000),
  medicines: z.array(z.object({
    name: z.string().trim().min(1).max(100), dose: z.string().max(100),
    times: z.array(TimeOfDay).max(6), asNeeded: z.boolean(), notes: z.string().max(300).optional(),
  })).max(10),
  documentIds: z.array(z.uuid()).max(5),
}).strict();

export const DeclarationPayload = z.object({
  schemaVersion: z.literal(1),
  declarationDate: z.iso.date(),               // must equal starts_on or starts_on − 1 day (camp tz)
  signerName: z.string().trim().min(2).max(100),
  statements: z.object({ noSymptoms: z.literal(true), noQuarantine: z.literal(true), noKnownContact: z.literal(true) }),
  signatureDocumentId: z.uuid(),
}).strict();
```

No server actions, no webhooks, no MCP server in this project.

## 10. Caching, background work, realtime, idempotency

| Topic | Decision |
|---|---|
| HTTP caching | Static assets: immutable hashed files, `max-age=31536000, immutable`; HTML: `no-cache`. API: `Cache-Control: no-store` everywhere (health data). |
| Hyperdrive query cache | **Disabled** (read-after-write for sync). |
| Device cache | The local DB *is* the cache. Own captures stay as BLOBs until uploaded; after sync, medic devices prefetch the camp's documents as BLOBs (Wi-Fi or on request, 150 MB cap per camp) for offline viewing. |
| Background jobs | One Cron Trigger (production only) runs all jobs in sequence with per-job limits. No Queues in the MVP. |
| Post-response work | Push notifications via `ctx.waitUntil` (≤ 30 s after the response). Push is a hint; correctness never depends on it. |
| Realtime | None (see § 7). |
| Idempotency | Push mutations: `applied_mutations(mutation_id)` + client UUIDs. Parent submissions: unique `(parent_link_id, client_submission_id)`. File PUT: same id and same SHA-256 → 200; different hash after `stored` → 409. Purge: re-runnable. Demo provisioning: one per request, rate-limited. |
| Ordering | Per camp, by `sync_changes.seq` (commit order). Within the device, outbox order. Display order by `occurred_at`, then `id`. |
| Pagination | Keyset everywhere (`seq`, `(occurred_at, id)`); no OFFSET. |

## 11. Non-functional requirements

### Mobile

| Requirement | Target | Check |
|---|---|---|
| Cold start → interactive *Today*, release build, mid-range Android (Pixel 6a class) | ≤ 2.5 s median | `adb shell am start -W`, 10 runs |
| Local write → UI updated | ≤ 100 ms | Performance mark in dev build |
| Swipe lists (50 children, FlashList) | 60 fps, < 5 % dropped frames | Android GPU profiler / Perf Monitor |
| Sync propagation, both apps foreground and online | ≤ 15 s p95 (≤ 5 s on Android with push hint) | Two-device scripted run |
| Initial sync of the demo camp (~2,000 changes) | ≤ 5 s on Wi-Fi | Timer in dev build |
| JS bundle (Hermes bytecode) | ≤ 6 MiB (raised from 5 MB in M8 by the author, see `docs/perf/m8-bundle.md`) | `expo export` size report in CI |
| Universal APK | ≤ 80 MB | EAS artifact size |
| Battery | No background polling; background task ≥ 15 min interval, OS-scheduled | Code review |
| Offline coverage | Every medic and leader flow except: create camp, invite, parent link creation, document download not yet cached | Maestro airplane-mode flows |

Mobile performance numbers come from the **Android release build** only. iOS
runs in Expo Go (development-mode bundle inside a host app), so its start-up
time and frame rate are not representative and are not reported.

### Web (parent pages, landing)

| Requirement | Target |
|---|---|
| LCP (Lighthouse mobile, slow 4G, p75 field target) | ≤ 2.0 s |
| INP | ≤ 200 ms |
| CLS | ≤ 0.05 |
| JS per route, gzipped | `/f` ≤ 130 KB, `/r` ≤ 110 KB, `/` ≤ 90 KB |
| Photo upload | Compressed on the phone to ≤ 1600 px, ≤ 600 KB typical |
| Accessibility | WCAG 2.2 AA, axe clean, usable at 200 % zoom and one-handed |

### API

| Requirement | Target |
|---|---|
| p95 server latency, warm database | pull (empty) ≤ 150 ms · push (50 mutations) ≤ 300 ms · parent submit ≤ 300 ms |
| Cold database (after scale-to-zero) | first request ≤ 1.5 s; reported separately |
| CPU per request | Measured in M0; budget ≤ 50 ms p95 for pull and parent endpoints, ≤ 200 ms for a push of 50 mutations (Workers Paid is on the account) |
| Load test (k6, preview) | 50 virtual devices (25 camps × 2) pulling every 15 s and pushing every 60 s, plus a departure spike of 200 parent submissions in 5 min; **20 req/s sustained for 10 min**; p95 ≤ 300 ms; errors < 0.5 % |
| Request body limits | JSON ≤ 256 KiB; files ≤ 8 MiB |
| Availability | Best effort (portfolio); the app is fully usable when the API is down |

### Plan budget (per month unless stated)

| Resource | Allowance | Expected use | Headroom risk |
|---|---|---|---|
| Workers requests | 10 M / month included (Workers Paid) | < 60,000 / month; a 10-min load test ≈ 12,000 | Low |
| Workers CPU | 30 s default per request; 30 M CPU-ms / month included (Paid) | a few to tens of ms per request | Low |
| Hyperdrive queries | unlimited on Workers Paid | ≈ 5 per request | Low |
| Cron Triggers | 5 per account, shared with the author's other projects on the same Cloudflare account | 1 | Low |
| Neon | 1 GB storage, 100 CU-h / project | < 50 MB; demo camps purged after 7 days | Low; watch CU-h during load tests |
| R2 | 10 GB-month, 1 M class A, 10 M class B | < 1 GB | Low |
| EAS Build | 15 Android builds (Free); iOS builds not used | ≈ 6–10 Android builds | Medium in M7–M8; local Android builds as fallback after installing the SDK |
| Expo Push | 600 notifications / s | negligible | Low |
| Turnstile | free | — | — |

Cost: **Workers Paid, already on the account** ($5 per month, shared with the
author's other projects on that account). Everything else stays on free tiers
(Neon, R2, Expo, Turnstile, FCM).

## 12. Observability

- **Worker logs**: structured JSON via Workers Logs (7-day retention, free
  0.5 GB/day), one line per request: `requestId`, route, status, duration,
  CPU time, actor kind (`member` / `parent` / `none`), camp id, counts
  (mutations applied / conflicts / rejected, changes returned). Never names,
  health text, tokens, file contents or IP addresses (only a salted hash for
  rate-limit forensics).
- **Sync health metrics** (logged counters, queryable in Workers Logs): push
  batch size, conflict rate, rejected codes, pull page count, cursor lag per
  device (`serverSeq − deviceCursor` reported by the app on pull).
- **Mobile**: an in-app *Diagnostika* screen (outbox size, last sync, cursor,
  scheduled notifications, exact-alarm permission) for testers. Crash
  reporting (Sentry with PII scrubbing) is *later*; it needs an account.
- **Audit log** (`audit_events`): document reads, report views, member and link
  changes, session revocations, purges. Readable by the camp's medic.
- **AI usage and cost**: not applicable (no AI in the MVP).

## 13. Environments and configuration

| Environment | API / web | Database | Mobile build |
|---|---|---|---|
| **local** | `wrangler dev` (Worker + static `out/`) on `localhost:8787` | Docker Postgres 18 via Hyperdrive `localConnectionString` | Android dev client (device or emulator) and Expo Go on the iPhone (`npx expo start`, same Expo account), both pointing at the Mac's LAN IP |
| **preview** | Worker env `preview` → `zdravka-preview.<subdomain>.workers.dev` | Neon branch `preview` | EAS profile `preview` (APK, internal distribution) |
| **production** | Worker `zdravka` → `zdravka.<subdomain>.workers.dev` | Neon branch `production` (default) | EAS profiles `apk` (GitHub Release) and `production` (store-ready, not built by default); iOS: Expo Go only |

Only production has the Cron Trigger (one per account budget).

### Environment variables and bindings

| Name | Where it lives | Secret | Purpose |
|---|---|---|---|
| `HYPERDRIVE` | `wrangler.jsonc` binding (id per env) | id: no; the connection string inside Hyperdrive: **yes** | Postgres as `zdravka_app` |
| `FILES` | `wrangler.jsonc` R2 binding | no | Documents bucket |
| `ASSETS` | `wrangler.jsonc` assets binding | no | Static export |
| `RL_AUTH`, `RL_API`, `RL_PARENT`, `RL_DEMO` | `wrangler.jsonc` `ratelimits` | no | Rate limits |
| `APP_ENV` | `wrangler.jsonc` vars | no | `production` / `preview` |
| `PUBLIC_BASE_URL` | `wrangler.jsonc` vars | no | Builds parent links |
| `BETTER_AUTH_URL` | `wrangler.jsonc` vars | no | Better Auth base URL |
| `BETTER_AUTH_SECRET` | `wrangler secret put` / `.dev.vars` | **yes** | Better Auth signing |
| `LOG_HASH_SALT` | `wrangler secret put` / `.dev.vars` | **yes** | Salted IP hashes in logs |
| `TURNSTILE_SECRET_KEY` | `wrangler secret put` / `.dev.vars` | **yes** | Server-side Turnstile check |
| `EXPO_ACCESS_TOKEN` | `wrangler secret put` / `.dev.vars` | **yes** | Expo push "enhanced security" |
| `DEMO_DAILY_CAP` | `wrangler.jsonc` vars | no | Max demo camps per day (default 300) |
| `NEXT_PUBLIC_TURNSTILE_SITE_KEY` | `apps/web/.env` (build time) | no | Turnstile widget |
| `DATABASE_URL` | `.env` (local, gitignored), GitHub secret per env | **yes** | Owner connection for Prisma Migrate only (direct, unpooled) |
| `SHADOW_DATABASE_URL` | `.env` (local) | no (local Docker) | Prisma Migrate shadow DB |
| `CLOUDFLARE_API_TOKEN` | GitHub secret | **yes** | Deploy from CI (Workers + Hyperdrive edit only) |
| `CLOUDFLARE_ACCOUNT_ID` | GitHub variable | no | Deploy from CI |
| `EXPO_TOKEN` | GitHub secret (optional) | **yes** | EAS builds from CI |
| `EXPO_PUBLIC_API_BASE_URL` | `eas.json` env per profile | no | App → API base URL |
| `GOOGLE_SERVICES_JSON` | EAS environment variable (file) | treated as secret | FCM client config for Android |
| FCM V1 service-account key | EAS credentials (uploaded by the user) | **yes** | Expo push → FCM |
| Android upload keystore | EAS managed credentials (backup in the user's password manager) | **yes** | APK signing |

`.env.example` and `.dev.vars.example` list names only. gitleaks runs in CI.

## 14. How this maps to AWS

The Worker is a Hono app, and Hono runs unchanged on AWS Lambda behind API
Gateway (or in a container on ECS Fargate); the static Next.js export goes to
S3 behind CloudFront. Neon is plain Postgres: Prisma, the migrations, the
`zdravka_app` role, the RLS policies and the transaction-local settings move to
RDS or Aurora PostgreSQL unchanged, with RDS Proxy taking Hyperdrive's place.
R2 is S3-compatible, so the file module swaps its binding for the AWS SDK and
presigned URLs. The Cron Trigger becomes an EventBridge Scheduler rule, the
Rate Limiting binding becomes WAF rate-based rules, Turnstile becomes WAF
CAPTCHA, and Workers Logs become CloudWatch Logs. Better Auth is a library and
moves with the API (Cognito is the managed alternative). Push stays on Expo
Push / FCM, or SNS mobile push to FCM and APNs. The mobile app does not change.

## 15. Risks and spikes (resolved in M0)

| Risk | Spike / check | Fallback |
|---|---|---|
| Prisma 7 + `adapter-pg` + Hyperdrive interactive transactions with `set_config(…, true)` on Workers | M0 spike: request-scoped tx, RLS test, CPU time | Batch transactions per query (Prisma's RLS extension pattern), or app-layer only with RLS kept for scripts |
| CPU per request (Prisma compile, Better Auth) | M0: Workers Logs `cpuTime` on push of 50 mutations | Workers Paid is on the account (30 s default); optimise only if the NFR budget is missed |
| iOS only in Expo Go: App Store Expo Go supports one SDK at a time (58 today), and Apple approval of Expo Go builds stalled for SDKs 55–57 in 2026 | Check the App Store Expo Go version before each milestone | Stay on SDK 58 until store Expo Go moves, then upgrade within weeks; if store Expo Go is unavailable, iOS is shown only by the recorded video |
| Face ID and background tasks inside Expo Go on iOS are not documented | M0/M1 check on the author's iPhone | Lock skipped with a visible banner; reminder window extended on app open |
| Better Auth Expo client targets SDK 55 | M0: anonymous sign-in + bearer from an SDK 58 dev build | Bearer plugin with our own SecureStore storage (no `@better-auth/expo`) |
| SQLCipher via `expo-sqlite` + Drizzle (Android builds) | M0: Android dev build, `PRAGMA cipher_version` check; Expo Go reports the unencrypted mode | Plain repositories on `expo-sqlite` without Drizzle |
| iOS local notification limit (64) is documented only on a deprecated page | Scheduler budget 48 + test with 70 scheduled | Smaller window (24 h) |
| Android exact alarms denied by default | Permission flow + inexact fallback | Visible warning; earlier reminder offset |
| EAS free build quota (15 per platform per month) | Build only at milestones | `eas build --local` for Android after installing the SDK |
