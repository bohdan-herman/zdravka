# M0 baseline (2026-12-08)

Measured on the author's Mac (Apple Silicon, Node 24.21, Docker Postgres
18.7). Local numbers are a baseline for later comparison, not NFR evidence:
the NFRs in [`../02-architecture.md`](../02-architecture.md) § 11 are checked
on the preview deployment and on the Android release build.

| What | Value | How |
|---|---|---|
| Worker bundle (upload size) | 6,740.50 KiB raw, 1,750.37 KiB gzip (Prisma query compiler WASM 3.4 MB of it) | `pnpm --filter @zdravka/api build` (`wrangler deploy --dry-run`); limit 64 MiB |
| Mobile JS bundle (Hermes bytecode) | Android 3.54 MB, iOS 3.56 MB | `expo export`; budget ≤ 5 MB, checked in CI |
| Static pages | `/` 7 inline scripts, 404 page 6; no inline styles | `apps/web/out`, `_headers` generator |
| Spike A, local: request transaction + 50 Prisma inserts (rolled back) | 31–37 ms wall time | `POST /api/v1/spike/data-path` on `wrangler dev`, local Hyperdrive to Docker |

Measured on the deployed preview (2026-12-08, `wrangler tail`, Neon
`aws-eu-central-1`, Hyperdrive caching off):

| What | Value |
|---|---|
| `GET /api/v1/health` | CPU 0–6 ms, ~80–105 ms round trip from Prague |
| Anonymous sign-in | CPU 82–125 ms, wall 184–216 ms |
| Spike A: session + request transaction + 50 inserts (rolled back) | CPU 76–233 ms, wall 1.24–1.77 s (≈ 25 ms per database round trip) |

Still to measure: cold start of the empty Android dev build on the phone
(M0.6).
