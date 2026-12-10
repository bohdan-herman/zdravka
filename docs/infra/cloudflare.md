# Cloudflare plan

> Stage: ARCHITECT · Date: 2026-12-08 · Config draft:
> [`apps/api/wrangler.jsonc`](../../apps/api/wrangler.jsonc). Facts checked
> against the linked official pages on 2026-12-08. Items that need the
> author's account are marked **TODO(user)**; agents never create resources
> without the author's explicit yes.

## 1. What runs where

| Piece | Cloudflare product | Name |
|---|---|---|
| API (`/api/*`), Better Auth, cron handler | Worker (Hono) | `zdravka` (production), `zdravka-preview` |
| Landing, parent form `/f`, report `/r`, privacy policy | Workers Static Assets from the Next.js static export | same Worker |
| Postgres connection pooling | Hyperdrive (caching **off**) | `zdravka-prod`, `zdravka-preview` |
| Files | R2, private, EU jurisdiction | `zdravka-files`, `zdravka-files-preview` |
| Abuse limits | Rate Limiting bindings | `RL_AUTH`, `RL_API`, `RL_PARENT`, `RL_DEMO` |
| Bot check on the web-only demo | Turnstile (managed widget) | one widget for both hostnames |
| Scheduled jobs | 1 Cron Trigger (production only) | `0 2 * * *` (UTC) |
| Logs | Workers Logs (observability enabled) | — |

Not used in the MVP: Queues, KV, D1, Durable Objects, Images, AI Gateway,
OpenNext caches. Each has a note in the ADRs on when it would be added.

## 2. Worker configuration notes

- `compatibility_date`: the date of M0 (Cloudflare recommends the current date
  for new projects); `nodejs_compat` is required by Prisma's driver adapter and
  `pg` ([compatibility dates](https://developers.cloudflare.com/workers/configuration/compatibility-dates/),
  [Prisma on Workers, v7](https://www.prisma.io/docs/orm/v7/prisma-client/deployment/edge/deploy-to-cloudflare)).
- `wrangler.jsonc` is the recommended format; `observability.enabled` defaults to
  true for new Workers ([configuration](https://developers.cloudflare.com/workers/wrangler/configuration/)).
- Static assets: `run_worker_first: ["/api/*"]`; requests to static assets are
  free and unlimited; `/api/*` requests are billed as Worker requests and get
  `429` on Free once the daily limit is hit
  ([assets binding](https://developers.cloudflare.com/workers/static-assets/binding/),
  [billing](https://developers.cloudflare.com/workers/static-assets/billing-and-limitations/)).
- Security headers for static pages: a `_headers` file generated after
  `next build` (CSP with SHA-256 hashes of inline scripts, HSTS,
  `X-Content-Type-Options`, `Referrer-Policy: no-referrer`, `Permissions-Policy`,
  `frame-ancestors 'none'`). API responses get the same from Hono middleware plus
  `Cache-Control: no-store`.
- Per-request clients: Prisma and `pg` clients are created inside each request
  (a global client fails with "Cannot perform I/O on behalf of a different
  request") ([OpenNext troubleshooting](https://opennext.js.org/cloudflare/troubleshooting),
  [Hyperdrive + node-postgres](https://developers.cloudflare.com/hyperdrive/examples/connect-to-postgres/postgres-drivers-and-libraries/node-postgres/)).
- Hyperdrive with Neon: use the **direct (unpooled)** connection string; `pg` ≥
  8.16.3 ([Neon guide](https://developers.cloudflare.com/hyperdrive/examples/connect-to-postgres/postgres-database-providers/neon/)).
  Hyperdrive pools in transaction mode, so the app uses only
  transaction-local settings ([how it works](https://developers.cloudflare.com/hyperdrive/concepts/how-hyperdrive-works/)).
- Rate limiting: binding key `ratelimits`, period 10 or 60 s, counts per
  Cloudflare location and approximate; needs Wrangler ≥ 4.36.0. GA since
  2025-09-19 ([binding](https://developers.cloudflare.com/workers/runtime-apis/bindings/rate-limit/),
  [GA](https://developers.cloudflare.com/changelog/post/2025-09-19-ratelimit-workers-ga/)).
  Longer windows (demo daily cap) are enforced in Postgres.
- Turnstile tokens are validated server-side with `siteverify`; tokens are
  single-use and expire after 300 s
  ([server-side validation](https://developers.cloudflare.com/turnstile/get-started/server-side-validation/)).
- The Cron Trigger runs in UTC; schedule changes take up to 15 minutes to
  propagate ([cron triggers](https://developers.cloudflare.com/workers/configuration/cron-triggers/)).
  The handler processes at most 10 camps per run and is idempotent.

## 3. Limits this project relies on (the account is on Workers Paid)

| Limit | Free | Paid | Our use | Source |
|---|---|---|---|---|
| Worker requests | 100,000 / day (reset 00:00 UTC) | 10 M / month incl., then $0.30 / M | < 2,000 / day; a 10-min load test ≈ 12,000 | [limits](https://developers.cloudflare.com/workers/platform/limits/), [pricing](https://developers.cloudflare.com/workers/platform/pricing/) |
| CPU per request | 10 ms | **30 s default**, up to 5 min | measured in M0 against the NFR budget | [limits](https://developers.cloudflare.com/workers/platform/limits/) |
| CPU per cron run | 10 ms | **30 s – 15 min** | I/O-bound purge of ≤ 10 camps | [limits](https://developers.cloudflare.com/workers/platform/limits/) |
| Memory | 128 MB | 128 MB | small | [limits](https://developers.cloudflare.com/workers/platform/limits/) |
| Subrequests per invocation | 50 | 10,000 | push sends ≤ 2 Expo requests; R2 purge batches ≤ 1,000 keys per delete | [limits](https://developers.cloudflare.com/workers/platform/limits/) |
| Worker size | 64 MiB uncompressed (no compressed limit since 2026-09-04) | same | Hono + Prisma + Better Auth: a few MiB | [changelog](https://developers.cloudflare.com/changelog/post/2026-09-04-increased-worker-size-limit/) |
| Cron Triggers | **5 per account** (shared with the author's other projects on the same Cloudflare account) | 1,000 | **1** | [limits](https://developers.cloudflare.com/workers/platform/limits/) |
| Hyperdrive | 100,000 queries / day; 10 configs; ~20 origin connections per config | unlimited queries; 100 configs | ≈ 5 queries per request; 2 configs | [pricing](https://developers.cloudflare.com/hyperdrive/platform/pricing/), [limits](https://developers.cloudflare.com/hyperdrive/platform/limits/) |
| R2 | 10 GB-month, 1 M class A, 10 M class B per month, free egress | pay as you go | < 1 GB | [pricing](https://developers.cloudflare.com/r2/pricing/) |
| Static assets | free, unlimited requests | same | landing + parent pages | [billing](https://developers.cloudflare.com/workers/static-assets/billing-and-limitations/) |
| Workers Logs | 0.5 GB / day ingestion, 7-day retention | 50 GB / cycle | small | [observability pricing](https://developers.cloudflare.com/observability/pricing/), [Workers Logs](https://developers.cloudflare.com/workers/observability/logs/workers-logs/) |
| Turnstile | free, up to 20 widgets | — | 1 widget | [plans](https://developers.cloudflare.com/turnstile/plans/) |
| Rate Limiting binding | Free-plan pricing not stated on the docs page (UNVERIFIED) | — | 4 bindings × 2 envs | [binding](https://developers.cloudflare.com/workers/runtime-apis/bindings/rate-limit/) |

**Plan.** The account is on **Workers Paid** (already paid, $5/month, shared
with the author's other projects on the same account): 30 s default CPU per
request, 10 M requests and 30 M CPU-ms per month included, unlimited Hyperdrive
queries. The Free column is kept for reference.

## 4. Setup the author does (TODO(user))

Agents run the `wrangler` commands only after the author says yes; nothing
below is done automatically.

1. **Neon**: project `zdravka` exists (created 2026-12-08: `aws-eu-central-1`,
   Postgres 18, compute 0.25–2 CU, default branch `production`). Still to do:
   branch `preview` (with the author's yes); after the first migration, in the
   SQL editor: `alter role zdravka_app login password '…'` (generate the password in
   a password manager; never paste it into chat).
2. **Hyperdrive** — in the Cloudflare dashboard (Storage & Databases →
   Hyperdrive → Create), *not* on the command line, so the password does not
   land in shell history:
   - `zdravka-prod`: Neon **direct** connection string of branch `production` (the default branch; direct = host without `-pooler`), user
     `zdravka_app`; **Caching: disabled**.
   - `zdravka-preview`: same for branch `preview`.
   - Paste the two ids into `apps/api/wrangler.jsonc` (ids are not secrets).
3. **R2**: enable R2 in the dashboard; then (agent, with a yes)
   `npx wrangler r2 bucket create zdravka-files --jurisdiction eu` and the same
   for `zdravka-files-preview`. No public access, no `r2.dev` URL.
4. **workers.dev subdomain**: check it in Workers & Pages → Settings; replace
   `TODO(user)-subdomain` in `wrangler.jsonc`.
5. **Turnstile** — required for **M7** (task M7.2b, the web-only demo form):
   create one managed widget with hostnames
   `zdravka.<subdomain>.workers.dev`, `zdravka-preview.<subdomain>.workers.dev`
   and `localhost`; site key → `apps/web/.env`; secret →
   `npx wrangler secret put TURNSTILE_SECRET_KEY` (and `--env preview`).
6. **Secrets** per environment: `BETTER_AUTH_SECRET` (32+ random bytes),
   `TURNSTILE_SECRET_KEY`, `EXPO_ACCESS_TOKEN` — typed into the `wrangler
   secret put` prompt, never into chat. All three are in `secrets.required`
   (top level and `env.preview`), so a deploy fails until each is set. The two
   switchable ones take the value `off` to switch their feature off on purpose
   (M8, security M-3). `TURNSTILE_SECRET_KEY` must be a real widget secret:
   Cloudflare's test secrets are refused outside development (security L-2),
   and the Worker then answers every request with a configuration error.
7. **CI token**: a Cloudflare API token limited to this account with *Workers
   Scripts: Edit* and *Hyperdrive: Edit* only, stored as the GitHub secret
   `CLOUDFLARE_API_TOKEN`; `CLOUDFLARE_ACCOUNT_ID` as a GitHub variable.

Check: `npx wrangler whoami` shows the account; `npx wrangler deploy --env
preview --dry-run` succeeds; `curl https://zdravka-preview.<subdomain>.workers.dev/api/v1/health`
returns `{"ok":true,…}`.

## 5. Local development

- `pnpm db:up` → Postgres 18 in Docker on `127.0.0.1:56432` (port chosen so it
  does not collide with other local databases) with the database `zdravka`,
  the owner `zdravka_owner` for migrations and `zdravka_app` with the
  local-only password used by `localConnectionString`; `pnpm db:deploy`
  applies the migrations.
- `pnpm dev:api` → builds `apps/web/out` and runs `wrangler dev` on
  `http://0.0.0.0:8787` (static pages + API, reachable from phones on the LAN).
  `apps/api/.dev.vars` (from `.dev.vars.example`) sets `APP_ENV=development`,
  the localhost URLs and `BETTER_AUTH_SECRET`.
- Running the cron locally: `wrangler dev --test-scheduled` and
  `curl "http://localhost:8787/__scheduled?cron=0+2+*+*+*"`. With the project
  config, `/__scheduled` is answered by the static-assets 404 page (only `/api/*`
  runs the Worker first), so the M8 check used a scratch copy of the config
  without `assets` (outside the repo). Verified 2026-12-09: a due camp is purged
  files first (R2 prefix, then rows and a `purge_log` row), a camp that is not due
  stays, a second run purges nothing.
- Switchable secrets locally (M8, security M-3): `secrets.required` lists
  `BETTER_AUTH_SECRET`, `TURNSTILE_SECRET_KEY` and `EXPO_ACCESS_TOKEN`, so
  `wrangler dev` loads all three from `.dev.vars` (a key missing from
  `secrets.required` would be dropped silently). `.dev.vars.example` sets the
  two switchable ones to `off`; put Cloudflare's always-pass test secret
  `1x0000000000000000000000000000000AA` into `TURNSTILE_SECRET_KEY` to try the
  web demo locally.
- The Android dev client and Expo Go on the iPhone point
  `EXPO_PUBLIC_API_BASE_URL` at the Mac's LAN IP.

## 6. State after M0 (2026-12-08)

- `apps/api/wrangler.jsonc` holds only what M0 uses: assets, Hyperdrive,
  `RL_AUTH` (namespace 3001 / 3011), `APP_ENV`, `PUBLIC_BASE_URL`,
  `BETTER_AUTH_URL`, and `secrets.required: ["BETTER_AUTH_SECRET"]`. The
  workers.dev subdomain is `bohdan-herman`.
- Arriving with their milestones: `FILES` (R2 buckets `zdravka-files`,
  `zdravka-files-preview`, EU jurisdiction) in M6.1, `RL_API` in M1.6,
  `RL_PARENT` in M5.4, `RL_DEMO` and `DEMO_DAILY_CAP` in M7.1, the Cron
  Trigger in M6.5, `LOG_HASH_SALT` with its first use. So the first preview
  deploy needs no R2 bucket.
- **M5 (written 2026-12-09, not deployed):** `RL_PARENT` (namespace 3004 /
  3014, 30 per 60 s, keyed by IP and by a prefix of the link hash) and `FILES`
  (R2 `zdravka-files` / `zdravka-files-preview`, jurisdiction `eu`) moved
  forward from M6.1 because parent uploads need `PUT /files/{id}`. **The next
  deploy fails until the author creates both buckets** (§ 4 step 3).
  `EXPO_ACCESS_TOKEN` switches remote push: `off` sends none (M8: required, see § 4 step 6).
- **M6 (written 2026-12-09, not deployed):** the Cron Trigger `0 2 * * *` on
  `zdravka` only (`"crons": []` on preview); its `scheduled` handler purges
  camps due under the retention rule (R2 prefix first, then
  `app.purge_camp`) and runs `app.housekeeping`. On preview run it by hand
  with `wrangler dev --test-scheduled` (§ above).
- **M7 (written 2026-12-09, not deployed):** `RL_DEMO` (namespace 3005 /
  3015, 3 per 60 s, per network — IPv4 address or IPv6 /64 — and per user)
  and `DEMO_DAILY_CAP` (300 / 100).
  The web demo needs a Turnstile widget (dashboard → Turnstile → add widget,
  hostnames `zdravka.bohdan-herman.workers.dev` and
  `zdravka-preview.bohdan-herman.workers.dev`, mode *Managed*): its secret goes
  to `wrangler secret put TURNSTILE_SECRET_KEY [--env preview]`, its site key
  (public, `0x4AAAAAAGnjNHTmOXKcVncG`) is in
  `apps/web/src/features/landing/turnstile-key.ts` and is chosen by hostname at
  runtime, so a web build without env cannot ship the test key (it did once:
  `check:bundle-secrets` rebuilds the web export). `NEXT_PUBLIC_TURNSTILE_SITE_KEY`
  still overrides it. With the
  secret set to `off` the web demo answers 503; locally `.dev.vars` may hold
  Cloudflare's always-pass test secret `1x0000000000000000000000000000000AA`,
  which only `APP_ENV=development` accepts (M8, security L-2).
- The Hyperdrive ids in `wrangler.jsonc` are zero placeholders until the author
  creates the configs; a deploy with them fails at upload.
- Before every deploy CI runs `pnpm check:bundle-secrets` (`wrangler deploy
  --dry-run --outdir` + canary scan of the bundle and the static assets).
