# ADR-0003: Neon Postgres as the database; Supabase is not used

- Status: **accepted** (2026-12-08) — decided by the author
- Deciders: author

## Context

The original plan named Supabase as the backend. On 2026-12-08 the author
changed it: *"пишем чистый бекенд а базу будем брать у неона"* ("we write our
own backend and take the database from Neon"), and confirmed it for this
project with *"Да, всё так"* ("yes, that's right") to the question: no
Supabase, own API on Cloudflare Workers, Postgres on Neon + Prisma, photos in
R2, no Google Play.

This ADR records the consequences for Zdravka.

## Considered options

| Option | Facts (checked 2026-12-08) |
|---|---|
| **Neon** | Free: 100 projects, 1 GB per project, 100 CU-hours per project per month, scale-to-zero after 5 min (cannot be turned off on Free), **free projects are not paused for inactivity**; compute is suspended only if CU-hours or 5 GB egress run out until the next period. EU regions: `aws-eu-central-1` (Frankfurt), `aws-eu-west-2` (London) ([pricing](https://neon.com/pricing), [plans](https://neon.com/docs/introduction/plans), [regions](https://neon.com/docs/introduction/regions)) |
| Supabase (rejected by the author) | Free: 2 active projects, 500 MB, pauses after 1 week of inactivity, no backups on Free ([pricing](https://supabase.com/pricing)) |

## Decision

- One Neon project `zdravka` in **`aws-eu-central-1` (Frankfurt)**, **Postgres
  18**, compute 0.25–2 CU (created 2026-12-08). The local Docker image uses the
  same major version.
- Branches: `production` (default) and `preview` (created with the author's
  yes). Free allows 10 branches.
- The Worker reaches Neon through **Hyperdrive** with Neon's **direct
  (unpooled)** connection string, as Cloudflare's Neon guide prescribes
  ([guide](https://developers.cloudflare.com/hyperdrive/examples/connect-to-postgres/postgres-database-providers/neon/)).
- Prisma Migrate uses the owner role over the unpooled URL (Neon warns that
  migrations through the pooler can time out on advisory locks;
  [Neon + Prisma](https://neon.com/docs/guides/prisma-migrations)).
- **No keep-alive cron.** Neon Free does not pause projects; the cost is a
  cold start of a few hundred milliseconds on the first query after 5 minutes
  idle, which the NFRs report separately.
- What Supabase would have provided is replaced as follows:
  - Auth → Better Auth in the Worker ([ADR-0006](0006-auth-better-auth-device-accounts.md));
    Neon Auth was checked and rejected there.
  - `auth.uid()` RLS → transaction-local settings and a non-bypass role
    ([ADR-0004](0004-data-access-prisma-and-rls.md)).
  - Storage → R2 ([ADR-0007](0007-file-storage-r2-through-worker.md)).
  - Realtime → not needed; sync is pull-based with an Android push hint
    ([ADR-0008](0008-offline-sync-protocol.md)).
  - pg_cron → the Worker's Cron Trigger.

## Consequences

- Positive: no inactivity pause, so the live demo stays up without a keep-alive
  and without using a Cron Trigger for it.
- Positive: plain Postgres with no vendor schemas in the domain model;
  portable to RDS / Aurora.
- Negative: auth, file access control and change capture are our code, which
  adds about three engineer-days compared with Supabase (estimated in the
  roadmap).
- Negative: 1 GB storage and 100 CU-hours per month. Demo camps are purged
  after 7 days and load tests are short; CU-hours are checked after each load
  test.
- No automatic long-term backups on Free beyond Neon's 6-hour history: the
  data is fictional and re-seedable, which is acceptable for the portfolio.

## Links

- [Neon roles (`neon_superuser` has BYPASSRLS)](https://neon.com/docs/manage/roles)
- [Neon RLS with an application role](https://neon.com/docs/guides/rls-query-execution)
- [Hyperdrive limits and pricing](https://developers.cloudflare.com/hyperdrive/platform/limits/)
