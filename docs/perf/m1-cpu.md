# M1 — Worker CPU per session request (2026-12-09)

**Question (M0 carry-over):** the preview showed 80–230 ms of Worker CPU for
requests that resolve a session, against the 50 ms NFR in
[`../02-architecture.md`](../02-architecture.md) § 11. Is it Better Auth, the
per-request Prisma client, or something else, and what belongs in M1.1?

## Method

Local `workerd` (vitest-pool-workers, the same runtime as production) against
Docker Postgres 18. Inside the isolate, each phase was timed with a busy loop
on `performance.now()` (which advances during synchronous work in local
workerd) and surfaced through an assertion diff, because console output from
the pool is swallowed. A Node 24 script timed Better Auth on its own. The
scratch benchmarks were deleted afterwards; the numbers below are the result.
Local numbers are not NFR evidence — they locate the cost.

| Phase (per request unless noted) | Local workerd |
|---|---|
| `new PrismaClient` with `adapter-pg` | 1–3 ms |
| **First raw query in a fresh isolate** (query-compiler WASM instantiation + connect) | **329 ms** |
| First raw query in a later request of the same isolate | 6–12 ms |
| First model query in an isolate / later ones | 23 ms / 1–2 ms |
| Interactive transaction with `set_config` | 3–6 ms |
| `createAuth()` (Better Auth instance) | 0–3 ms |

| Better Auth alone (Node 24) | Time |
|---|---|
| `betterAuth()` construction | 0.13 ms |
| `getSession` on a reused instance | 0.15 ms |
| construction + `getSession` | 0.25 ms |

## Conclusion

- The cost is **cold isolates**: the Prisma query compiler (3.4 MB WASM, see
  [`m0-baseline.md`](m0-baseline.md)) is instantiated on the first query of
  every new isolate. On the preview, with little traffic, almost every request
  lands on a fresh isolate, so the 80–230 ms is mostly this one-time cost.
- Better Auth is not the cause: building it per request costs well under a
  millisecond. **Decision for M1.1:** keep one Better Auth instance and one
  Prisma client per request (simple, no cross-request state; ADR-0004), and do
  not cache the instance in module scope.
- Warm requests stay inside the 50 ms budget locally by a wide margin
  (≈ 15–25 ms for session + transaction + a few queries).

## Still to measure (M8, on the preview)

`wrangler tail` CPU for sign-in, `GET /camps`, `POST /camps` and invite
redemption, warm and cold separately, after the M1 deploy. If cold-isolate CPU
counts against the NFR in practice, options in order: accept it (it is
per-isolate, not per-request), then Smart Placement, then a smaller Prisma
engine bundle when Prisma ships one.
