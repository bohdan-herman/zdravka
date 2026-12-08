-- Local Docker only (runs once when the volume is created).
--
-- 1. The runtime role with LOGIN and a local-only password. On Neon the first
--    migration creates it NOLOGIN and the author enables login by hand
--    (docs/infra/cloudflare.md § 4); locally it must exist with LOGIN already so
--    `wrangler dev` (Hyperdrive localConnectionString) and the integration tests
--    can connect. The migration's `create role` is skipped because it exists.
create role zdravka_app login password 'zdravka_app_local'
  nosuperuser nobypassrls nocreatedb nocreaterole noinherit;

-- 2. Shadow database for `prisma migrate dev` / `prisma migrate diff`.
create database zdravka_shadow owner zdravka_owner;
