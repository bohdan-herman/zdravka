# M8 load test (k6, preview)

Run on 2026-12-10, 09:46–09:52 UTC, against `https://zdravka-preview.bohdan-herman.workers.dev`
(main `2a94a06`, Worker version `16ebc82d`), Neon `preview` (Frankfurt) through Hyperdrive.
Script: [`load/zdravka.js`](../../load/zdravka.js), k6 `grafana/k6:2.4.0` in Docker on a MacBook
on home Wi-Fi in Prague. Server-side numbers come from `wrangler tail` during the same run
(1,691 events; `cpuTime` and `wallTime` per request).

A first attempt stopped in setup: the second anonymous sign-in got 403 because k6 kept
the session cookie of the first one (Better Auth refuses an anonymous sign-in on a live
session). The script now clears the cookie jar before each sign-in.

## Load

| Scenario | Shape |
|---|---|
| devices | 50 virtual phones over 3 demo camps: pull every 15 s, push of a 50-dose round every 60 s |
| parents | 12 families a minute: `/f`, `GET /parent/context`, `/r`, `POST /parent/report` |
| health | 1 request a second |

1,984 requests in 6 min (5.5 req/s), all M8 rate limits and quotas on. One network cannot
go above ~5 req/s of staff traffic (`RL_API` 300/min), so the NFR's 20 req/s for 10 min
needs several source networks and was **not** attempted.

## Results

**Correctness:** 1,984 / 1,984 checks passed, 0 unexpected errors, 0 rate-limited answers,
0 rejected mutations.

**Latency at the client** (k6, includes Wi-Fi and the route to Cloudflare):

| Endpoint | n | median | p95 | p99 | max |
|---|---|---|---|---|---|
| pull | 1,121 | 296 ms | 1.01 s | 8.47 s | 12.0 s |
| push (50 mutations) | 199 | 459 ms | 840 ms | 1.22 s | 2.07 s |
| parent context | 57 | 254 ms | 396 ms | 697 ms | 728 ms |
| parent report | 44 | 360 ms | 465 ms | 674 ms | 810 ms |
| health (no database) | 262 | 53 ms | 333 ms | 1.62 s | 14.2 s |
| initial sync of a demo camp | 3 | 341 ms | 384 ms | | 389 ms |

The health endpoint never touches the database and its server wall time is ≤ 9 ms, yet
the client saw a 14 s maximum: the long tails above are mostly the test machine's
network, not the Worker.

**At the server** (`wrangler tail`):

| Endpoint | CPU p50 | CPU p95 | CPU max | wall p95 | NFR |
|---|---|---|---|---|---|
| `GET /sync/pull` | 41 ms | 148 ms | 400 ms | 354 ms | wall ≤ 150 ms ✗ · CPU ≤ 50 ms ✗ |
| `POST /sync/push` (50) | 76 ms | 203 ms | 439 ms | 531 ms | wall ≤ 300 ms ✗ · CPU ≤ 200 ms ≈ |
| `GET /parent/context` | 25 ms | 39 ms | 174 ms | 224 ms | CPU ≤ 50 ms ✓ |
| `POST /parent/report` | 29 ms | 71 ms | 164 ms | 369 ms | CPU ≤ 50 ms ✗ (p95) |
| `GET /health` | 0 ms | 2 ms | 9 ms | 2 ms | — |

## Verdict

- **Met:** error rate (0 % < 0.5 %), parent context CPU, initial demo sync (≤ 5 s target,
  measured ≈ 0.4 s for the API part).
- **Not met:** p95 wall time of pull (354 ms vs 150 ms) and push (531 ms vs 300 ms); CPU
  p95 of pull (148 ms vs 50 ms) and parent report (71 ms vs 50 ms); 20 req/s for 10 min
  (not attempted from one network).
- **Likely causes** (to profile, not yet proven): each request opens a transaction, sets
  the RLS context and runs several queries over Hyperdrive at ~25 ms per round trip
  (M0 spike); Prisma client creation per request adds CPU (M1 `m1-cpu.md`). Candidates:
  fewer round trips per pull (one query per table batch), a cheap "nothing changed" path
  for empty pulls, and caching the Prisma client per isolate where it stays safe.

These are portfolio-scale numbers for a single camp medic's app; the app stays usable
offline whatever the API latency. The tuning is tracked in the roadmap after M8.
