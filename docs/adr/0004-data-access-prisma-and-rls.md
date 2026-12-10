# ADR-0004: Prisma 7 over Hyperdrive; application authorisation first, RLS as the second line

- Status: **accepted** (2026-12-08) — confirmed by the author at the architecture gate
- Deciders: author (at the architecture gate), idea-architect

## Context

The Worker is the only database client. Mobile devices and browsers never talk
to Postgres directly, and Neon's Data API is not enabled. The data is health
records of minors (fictional here, but designed as if real), so a single
missing `where camp_id = …` must not leak another camp's data.

Facts (checked 2026-12-08):

- **Prisma ORM 7** is the stable line (7.10.1). Prisma 8 is still a release
  candidate, and several "current" docs pages (including the Cloudflare
  Workers guide) already describe ORM 8 — use the `/v7/` doc paths and pin
  `prisma@^7` ([release status](https://www.prisma.io/docs/orm/release-status?view=full)).
- In v7 the Rust-free client is the default, `prisma-client` is the default
  generator (with `runtime = "workerd"`), a driver adapter is required
  (`@prisma/adapter-pg`), the datasource URL lives in the Prisma config file
  (new projects since 7.10.0 get `prisma7.config.ts`), `directUrl` is gone, and
  env vars are not auto-loaded
  ([generators](https://www.prisma.io/docs/orm/prisma-schema/overview/generators),
  [config reference](https://www.prisma.io/docs/orm/v7/reference/prisma-config-reference),
  [7.10.0](https://github.com/prisma/orm/releases/tag/7.10.0),
  [upgrade to v7](https://www.prisma.io/docs/guides/upgrade-prisma-orm/v7)).
- On Workers the client must be created **per request** (global clients fail
  with "Cannot perform I/O on behalf of a different request") and disconnected
  in `waitUntil`; Hyperdrive needs `pg` ≥ 8.16.3
  ([Prisma on Cloudflare, v7](https://www.prisma.io/docs/orm/v7/prisma-client/deployment/edge/deploy-to-cloudflare),
  [Hyperdrive + node-postgres](https://developers.cloudflare.com/hyperdrive/examples/connect-to-postgres/postgres-drivers-and-libraries/node-postgres/)).
- Hyperdrive pools in **transaction mode**; settings hold for the transaction
  and connections are `RESET` before reuse
  ([how Hyperdrive works](https://developers.cloudflare.com/hyperdrive/concepts/how-hyperdrive-works/)).
  Its read cache (up to 60 s) is not invalidated on writes, so it is turned off.
- Neon: `neon_superuser` (and roles created in the Console / API) have
  **BYPASSRLS**; roles created with SQL `CREATE ROLE` do not. Neon's own guide
  recommends a LOGIN role without BYPASSRLS and transaction-local
  `set_config` with pooled connections
  ([roles](https://neon.com/docs/manage/roles),
  [RLS guide](https://neon.com/docs/guides/rls-query-execution)).
- Prisma's official RLS example (a client extension that wraps each query in a
  batch transaction after `set_config`) is labelled "example only"
  ([example](https://github.com/prisma/prisma-client-extensions/tree/main/row-level-security)).

## Considered options

1. **Prisma as a bypass role, application authorisation only.** Simplest; one
   missed filter leaks data.
2. **Prisma's RLS client extension** (every query in its own batch transaction).
   Extra round trip per query; awkward with multi-query handlers like sync push.
3. **Explicit request transaction + RLS** (chosen): each request opens one
   interactive transaction, sets the actor with `set_config(…, true)`, and the
   data layer runs all queries on that transaction client.
4. supabase-js / PostgREST-style access. Not applicable (no Supabase; Neon Data
   API off).
5. Neon `pg_session_jwt` (JWT verified inside Postgres). Its JWK mode needs the
   unpooled connection, which conflicts with Hyperdrive pooling
   ([pg_session_jwt](https://neon.com/docs/extensions/pg_session_jwt)).

## Decision

**Option 3.**

- Runtime role **`zdravka_app`**: created with SQL (`CREATE ROLE … LOGIN
  NOBYPASSRLS`), not a member of `neon_superuser`, owns nothing, has only DML
  grants on `public` tables, `USAGE` on `auth` for Better Auth's tables, and
  `EXECUTE` on the `app` helper functions. Its password is set by the author in
  the Neon SQL editor and lives only inside the Hyperdrive config.
- Owner role (`neondb_owner`): Prisma Migrate and seed scripts only, never at
  runtime.
- Every table in `public` has `ENABLE` **and** `FORCE ROW LEVEL SECURITY` and
  per-operation policies (draft in [`db/rls.sql`](../../db/rls.sql)).
- `server/db/withRequestContext(ctx, fn)`:
  1. creates the Prisma client for this request (Hyperdrive connection string);
  2. `$transaction(async (tx) => …)` with a 5 s timeout;
  3. first statement: `select set_config('app.user_id', $1, true)` or
     `set_config('app.parent_link_id', $1, true)` (tagged template, never
     string concatenation);
  4. runs the handler's data-layer calls with `tx`;
  5. disconnects in `ctx.waitUntil`.
- Application-layer policies in `server/auth/policies.ts` are the **primary**
  guard and are tested on their own. RLS is the **second line** and is tested
  with the same tenant-isolation suite run directly against Postgres as
  `zdravka_app`.
- Privileged operations (camp creation side effects, invite redemption, parent
  link lookup, demo provisioning, purge, change capture) are `SECURITY DEFINER`
  functions in schema `app` with `set search_path = ''`, owned by the owner
  role, each doing exactly one thing.
- `$queryRaw` only as tagged templates; `$queryRawUnsafe` is banned by lint.

## Consequences

- Positive: defence in depth for the most sensitive tables; the isolation
  suite proves both layers.
- Positive: plain Postgres features, portable to RDS / Aurora.
- Negative: one interactive transaction per request costs a `BEGIN`/`COMMIT`
  round trip; acceptable at this scale and measured in M0.
- Negative, stated plainly: RLS here protects against **application bugs**,
  not against a compromised Worker, because the Worker chooses the setting.
  The threat model records this.
- `auth` schema tables (Better Auth) do not use RLS: Better Auth must look up a
  session before any actor is known. Only `zdravka_app` can reach them, and no
  route exposes them except through Better Auth.

## Fallback

If interactive transactions over Hyperdrive misbehave in the M0 spike: use
batch transactions per query (Prisma's extension pattern) for reads and keep
one interactive transaction only for sync push. CPU is not a constraint: the
account is on Workers Paid (30 s default per request).


## M0 outcome — spike A (2026-12-08)

**Local part: works.** Prisma 7.10.1 (`prisma-client`, `runtime = "workerd"`)
with `@prisma/adapter-pg` and `pg` 8.23.1 runs inside workerd and reaches
Postgres 18 through the Hyperdrive binding (`localConnectionString`) as
`zdravka_app`. `withRequestContext` (`apps/api/src/server/db/request-context.ts`)
is implemented as decided above; integration tests prove on one pooled
connection that the actor set with `set_config(…, true)` is gone after COMMIT
and ROLLBACK, that the next transaction sees only its own actor and that
concurrent requests stay apart. `POST /api/v1/spike/data-path` on `wrangler
dev`: actor `null` before and after the transaction, the caller inside, 50
Prisma inserts rolled back in 31–37 ms wall time.

Facts found on the way:

- The Prisma CLI resets only the schemas it manages, so a hand-made table in
  schema `app` broke shadow-database replays. `app.camp_sync_counters` is
  therefore a Prisma model in schema `app` (datasource `schemas` now lists
  `app`); helper functions in `app` stay hand-written SQL.
- Tests run with `@cloudflare/vitest-plugin` per project config; in a
  multi-project Vitest run its module fallback resolved `pg-cloudflare`
  without the `workerd` condition.

**Deployed part: works** (2026-12-08, `zdravka-preview`, Hyperdrive
`zdravka-preview` with caching off → Neon branch `preview`, Postgres 18,
`aws-eu-central-1`). Six spike requests with a signed bearer token:

| Check | Result |
|---|---|
| Actor before the transaction (pooled connection) | `null` in 6 of 6 |
| Actor inside the transaction | the caller in 6 of 6 |
| Actor after COMMIT/ROLLBACK | `null` in 6 of 6 |
| Backend reused by a later request | pid 2631 served two different requests; the later one saw no actor before setting its own |
| 50 Prisma inserts in the request transaction (rolled back) | wall 1.05–1.47 s (≈ 25 ms per round trip Worker → Hyperdrive → Neon) |
| Worker CPU per request (`wrangler tail`, `cpuTime`) | spike 76–233 ms (median ≈ 118 ms, the highest on a cold isolate); anonymous sign-in 82–125 ms; `GET /api/v1/health` 0–6 ms |

Consequences:

- **Interactive transaction + transaction-local actor over Hyperdrive is
  confirmed.** No fallback needed.
- **Round trips, not CPU, dominate writes.** One INSERT per mutation costs
  about 25 ms of latency, so a push of 50 mutations done row by row would miss
  the 300 ms p95 target. M2.3 batches inserts per entity (multi-row
  `createMany` / one statement per table) and keeps per-mutation savepoints
  only where a mutation can conflict.
- **CPU budget.** A request that builds Better Auth, resolves a session and
  runs Prisma costs about 80–130 ms of CPU warm; the 50 ms p95 budget for pull
  and parent endpoints in the architecture NFRs is not met as is. Workers Paid
  allows 30 s, so this is a cost and latency matter, not a failure: M1.1
  measures session resolution alone and caches the Better Auth instance per
  isolate where the per-request Prisma client allows it; the NFR table is
  updated with the measured budget then.

The spike route was removed after this measurement.

## M1 outcome (2026-12-09, code phase)

Written in the build-then-verify mode (roadmap note): the code and its tests
exist; the tests run in M8.

- **RLS baseline migration** `20261209090000_m1_rls_baseline`: the helper
  functions of `db/rls.sql` §3–5 (`app.current_user_id`, `member_camp_ids`,
  `medic_camp_ids`, `parent_scope`, `visible_profile_ids`, all `SECURITY
  DEFINER` with `search_path = ''`), the profile triggers, append-only and
  same-camp triggers, `app.create_camp` and `app.redeem_invite` (§7a), and
  ENABLE + FORCE with every policy of §8 on all 17 `public` tables. Deferred
  to their milestones: change capture §6 (M2.2), `resolve_parent_link` §7b
  (M5.4), purge and housekeeping §7c–e (M6.5), demo provisioning §7f (M7.1).
- `camps_creator_ck` was dropped: `created_by_id` is `ON DELETE SET NULL`, so
  the check made account deletion (US-22) impossible for any camp creator.
- Prisma's global `omit` hides `camp_invites.token_hash` and
  `parent_links.token_hash` from every query result.
- **Policies first, RLS second:** `server/auth/policies.ts` is a deny-by-default
  action matrix per role; every camp route calls `authorize()` inside the
  request transaction and answers 403 alike for "not a member", "revoked" and
  "no such camp" (no existence oracle).
- **CPU:** see [`../perf/m1-cpu.md`](../perf/m1-cpu.md). The per-request cost
  measured on the preview is the cold-isolate instantiation of the Prisma
  query compiler, not Better Auth (0.25 ms to build and resolve a session), so
  the Better Auth instance stays per request and is **not** cached per isolate
  (this replaces the M0 note above).
- **Batching (M2.3, binding):** `POST /sync/push` must not insert row by row.
  Within the one push transaction, mutations are grouped per table and written
  with one multi-row statement per table (`createMany` or a tagged
  `INSERT … SELECT FROM unnest(…)`); per-mutation savepoints are used only for
  versioned updates that can conflict. Target: ≤ 5 database round trips for a
  push of 50 inserts (≈ 25 ms each on the preview).

### M2 outcome (2026-12-09, code written; measured in M8)

- **Round trips are constant, not ≤ 5.** The push as built takes a fixed
  number of round trips regardless of batch size — ≈ 8–10 for any push up to
  100 mutations: the actor `set_config`, the stored-results lookup in
  `applied_mutations`, one `UNION` query for every referenced row, the
  `push_group` savepoint, one statement per single-writer row
  (`createMany … skipDuplicates` for new rows, `updateMany … WHERE version`
  per edit), one `createManyAndReturn` per append-only table, and one
  `createMany` for the results. At ≈ 25 ms each that is ≈ 200–250 ms of
  database time, within the M2 budget (push of 50 ≤ 300 ms p95). The "≤ 5"
  above assumed inserts only; versioned edits and idempotency need their own
  statements. Each child or plan edit is one statement, so a push of many
  edits grows by one round trip per edit — rare (medic edits), and bounded by
  100.
- **Poison mutations:** if the grouped fast path hits an unforeseen statement
  error, the group savepoint is rolled back and the mutations are applied one
  by one under `push_one` savepoints; the failing one is answered `invalid`
  and logged without its payload, so one bad mutation never blocks a device's
  outbox.

## Links

- [Prisma v7 transactions](https://www.prisma.io/docs/orm/v7/prisma-client/queries/transactions)
- [Prisma multiSchema GA (6.13.0)](https://www.prisma.io/changelog/2025-07-30)
- [Hyperdrive limits](https://developers.cloudflare.com/hyperdrive/platform/limits/)
