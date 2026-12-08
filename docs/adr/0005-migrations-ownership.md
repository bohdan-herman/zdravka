# ADR-0005: Prisma Migrate owns the schema; SQL for RLS, roles, functions and triggers lives in the same migrations

- Status: **accepted** (2026-12-08) — confirmed by the author at the architecture gate
- Deciders: author (at the architecture gate), idea-architect

## Context

The schema has two kinds of objects:

1. Tables, columns, indexes and foreign keys that Prisma can express.
2. Objects Prisma cannot express: RLS policies, `FORCE ROW LEVEL SECURITY`,
   roles and grants, `SECURITY DEFINER` functions, the change-capture and
   append-only triggers, partial unique indexes and check constraints.

Two tools owning DDL (for example Prisma plus a separate SQL runner) drift
apart.

## Decision

- **Prisma Migrate is the single owner** of `prisma/migrations/`.
- Objects of kind 2 are written by hand into the same migration files using
  `prisma migrate dev --create-only`, then edited, then applied
  ([customizing migrations, v7](https://www.prisma.io/docs/orm/v7/prisma-migrate/workflows/customizing-migrations)).
- Order inside the first migrations (M0/M1):
  1. schemas `app` and `auth`, roles `zdravka_app` (NOLOGIN at first; the
     author adds LOGIN and a password manually, see the roadmap);
  2. Prisma-generated tables;
  3. constraints and indexes Prisma cannot express;
  4. helper functions, triggers, grants;
  5. `ENABLE` + `FORCE ROW LEVEL SECURITY` and policies.
- `db/rls.sql` is the **architect's draft**, not a runtime artefact. The engineer
  moves its contents into migrations in M0/M1 and then deletes or archives the
  draft so there is one source of truth.
- Migrations run with the **owner** connection (`DATABASE_URL`, unpooled):
  locally against Docker Postgres, in CI against the Neon `preview` branch
  before deploying preview, and against `production` before deploying production.
- A CI check runs `prisma migrate diff` to fail if the schema and migrations
  disagree, and runs the RLS test suite after migrating a fresh database.
- Seed: `prisma7.config.ts` → `migrations.seed` runs `packages/domain`'s demo
  generator through the same `app.provision_demo_camp` function used in
  production (seeding no longer runs automatically in Prisma 7).

## Consequences

- One history, reviewable in pull requests, replayable from zero.
- Hand-written SQL must be tested: every policy has an isolation test.
- Prisma does not know about policies; `migrate dev` will not regenerate them.
  Changing a table's RLS means writing a new migration by hand.


## M0 notes (2026-12-08)

The first migration (`prisma/migrations/20261208144919_init`) contains
db/rls.sql §§ 1–2 in the order above. One change to the draft: the per-camp
counter is a Prisma model (`CampSyncCounter`, schema `app`), because Prisma
resets only the schemas it manages and a hand-made table in `app` broke
shadow-database replays. Grants, CHECK constraints and the partial unique
index stay hand-written. `pnpm db:check` (`prisma migrate diff
--from-migrations … --to-schema … --exit-code`) runs in CI after `prisma
migrate deploy` on a fresh database.

## Links

- [Prisma config reference (v7)](https://www.prisma.io/docs/orm/v7/reference/prisma-config-reference)
- [Neon: Prisma migrations use the unpooled URL](https://neon.com/docs/guides/prisma-migrations)
