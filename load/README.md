# Load test (k6)

`zdravka.js` checks the API targets of
[`docs/02-architecture.md` § 11](../docs/02-architecture.md#11-non-functional-requirements).
Run it only against our own preview deployment, and only after the author
agrees: it uses Workers requests and Neon compute (CU-hours).

## What it does

**Setup** (about 1 minute):
- 3 anonymous sign-ins, 13 s apart, to stay within `RL_AUTH` (5 a minute).
- 3 demo camps, one per account. Each is seeded and purged after 7 days.
- A full initial pull of each camp (`initial_sync_ms`).
- 1 more account with one small regular camp that ended 116 days ago, for
  the parent report. It has one fictional child, a parent link and a
  published report. The camp lives until its retention purge, 6 months after
  its end date.

**Scenarios** (5 minutes by default):

| Scenario | Load | Requests |
|---|---|---|
| `devices` | 50 virtual phones, spread over the 3 camps | pull every 15 s; a round of 50 dose records every 60 s |
| `parents` | 12 families a minute | `/f`, `GET /parent/context`, `/r`, `POST /parent/report` |
| `health` | 1 a second | `GET /api/v1/health` |

The M8 rate limits and quotas stay on. From one machine, every request comes
from one network:
- **Device traffic:** about 250 requests a minute. `RL_API` allows 300 a
  minute per network.
- **Parent traffic:** 24 calls a minute. `RL_PARENT` allows 30.
- **429 answers:** counted in `rate_limited` and treated as expected, not as
  errors (`unexpected_errors`).

One machine therefore cannot reach the 20 req/s of the NFR without tripping
the limits. That needs several networks.

**Quotas used per run**, per network in 24 hours:
- 4 of 30 anonymous sign-ups;
- 3 of 5 demos;
- 1 of 10 camps.

## Run

k6 runs from the official image, pinned to a version:

```sh
docker run --rm -v "$PWD/load:/scripts:ro" \
  -e BASE_URL=https://zdravka-preview.bohdan-herman.workers.dev \
  grafana/k6:2.4.0 run /scripts/zdravka.js | tee /tmp/zdravka-k6.txt
```

**Options** (passed with `-e`):
- `DURATION`: default `5m`.
- `DEVICES`: default `50`.
- `CAMPS`: default `3`, at most 3 per account a day.

**Worker CPU time:**
- `pnpm --filter @zdravka/api exec wrangler tail --env preview --format json`
  during the run;
- or the Workers dashboard (Metrics → CPU time).

Record the results in `docs/perf/m8-load.md`.
