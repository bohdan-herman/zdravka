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

Still to measure (roadmap M0, needs the author's yes or a device):

| What | Where |
|---|---|
| Worker CPU time of the spike request and of `/api/v1/health` | Workers Logs (`cpuTime`) on `zdravka-preview` (M0.5) |
| Cold start of the empty Android dev build | Android phone, dev build from EAS (M0.6) |
