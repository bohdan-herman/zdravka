# ADR-0008: Offline-first sync — device outbox, per-camp ordered change log, append-only medical record

- Status: **accepted** (2026-12-08) — confirmed by the author at the architecture gate
- Deciders: author (at the architecture gate), idea-architect

## Context

The camp may have no signal for days. The medic and at least one leader record
doses and incidents on their own phones. Every flow except a few online-only
setup steps must work offline, and the two phones must converge whenever
either sees a network. Some data is safety-critical: a dose given twice must
never be hidden by a merge.

Scope cuts confirmed for the MVP: child records and medication plans are
edited **only by the medic**; the medical record (doses, diary) is
**append-only** — corrections are new entries; sync must work for **two or
more devices**; no peer-to-peer sync.

## Decision drivers

1. No data loss, ever (an entry recorded on a phone reaches the server
   exactly once, whatever the retries).
2. Convergence: after both devices sync, both show the same state as the
   server.
3. Safety conflicts are visible, not merged.
4. Works with plain Postgres and the Worker (no extra service, no inactivity
   shutdowns during the off-season).
5. Explainable and testable in a review.

## Considered options

| Option | Notes |
|---|---|
| **Hand-written protocol** (chosen) | Device outbox + idempotent mutations; server change log via triggers; per-camp sequence |
| PowerSync (cloud) | Mature RN SDK; Free has 2 GB synced, 500 MB hosted, 50 clients, and **deactivates after one to two weeks of inactivity** (the pricing page says both) — bad for a seasonal app and a portfolio demo; Pro from $49/month ([pricing](https://www.powersync.com/pricing)) |
| PowerSync Open Edition (self-hosted) | Needs a long-running service (container) next to Postgres logical replication; nowhere to run it for free here |
| ElectricSQL, Zero, Replicache | Need their own servers or are read-path only; same hosting problem |
| CRDT document per camp (Automerge / Yjs) | Overkill for append-only records; hard to query and to enforce RLS |

## Decision

### Data classes

| Class | Tables | Who writes | Conflict rule |
|---|---|---|---|
| Append-only events | `dose_events`, `diary_entries`, `submission_reviews` | medic, leader | None possible: both devices' entries are kept; ordered by `occurred_at`, then `id` |
| Single-writer mutable | `children`, `medication_plans`, `camps`, `child_documents` (status, deletion) | medic only | Optimistic concurrency on `version`; stale write → `conflict`, server wins, rejected edit kept for the medic |
| Server-born | `parent_submissions`, `camp_members`, `parent_links` (without token hash), `profiles` (display names) | server, parent link | Read-only on devices |

Corrections: a diary entry with `supersedes_id` marks the earlier one as
corrected; a dose recorded again for the same slot replaces the slot's status
(the latest `recorded_at` wins) while history keeps both.

**Safety conflict:** two `given` events for the same `(plan_id, slot_at)` from
different users or devices → the slot state is `possible_double_dose`
(computed by `packages/domain`, on every device and in the report) → a red card
in *Today* until the medic appends a resolution note (a diary entry of kind
`dose_review` with `resolves_dose_event_id` → the dose event).

### Device → server: outbox and push

- Every local write is one SQLite transaction that changes the local tables
  **and** inserts an outbox row `{mutationId (UUIDv7), type, payload,
  createdAt, attempts, lastError}`. The UI updates immediately from the local
  tables.
- The sync loop sends outbox rows in order, at most 100 per request, to
  `POST /api/v1/sync/push`.
- The server runs **one transaction per batch, one savepoint per mutation**:
  1. look up `applied_mutations(mutation_id)`; if present, return the stored
     result (retry-safe);
  2. authorise (role, camp, ownership of referenced rows via composite FKs);
  3. apply: append-only → `INSERT … ON CONFLICT (id) DO NOTHING` (if a row with
     that id exists for a *different* camp or author → `rejected: id_taken`);
     mutable → `UPDATE … WHERE id = ? AND version = ?` (0 rows → `conflict`
     with the current row) or `INSERT` when `baseVersion` is null;
  4. store the result in `applied_mutations`.
- Result per mutation: `applied` / `duplicate` → delete the outbox row;
  `conflict` → move to the local *Sync problems* list, accept the server row;
  `rejected` → move to *Sync problems* with the code (never silently dropped);
  network error / 5xx → keep, retry with exponential backoff (2 s … 5 min,
  jitter).
- Batches are idempotent as a whole: a timeout after commit is resolved by
  the retry returning the stored results.

### Server → device: change log and pull

- An `AFTER INSERT OR UPDATE OR DELETE` trigger on every synced table calls
  `app.capture_change()` (`SECURITY DEFINER`), which:
  1. `UPDATE app.camp_sync_counters SET seq = seq + 1 WHERE camp_id = …
     RETURNING seq` — the row lock is held until commit, so writers in one camp
     are serialised and **sequence order equals commit order** (no gaps visible
     to readers, no missed rows);
  2. inserts into `public.sync_changes (camp_id, seq, entity, row_id, op,
     audience, payload)` where `payload` is the row as JSON minus server-only
     columns, and `audience` is `medic` for inbox, documents and links.
- `GET /api/v1/sync/pull?campId&cursor&limit` returns `seq > cursor` in order,
  filtered by audience for leaders, plus `nextCursor` and `hasMore`.
- The device applies a page in **one SQLite transaction**: upsert by id (or
  delete), then store the cursor. Re-applying a page is a no-op.
- **Rebase rule:** a server row is not applied over a local row that has a
  pending outbox mutation; it is applied after that mutation's result arrives.
- **Compaction (cron):** for mutable rows, older changes of the same
  `(camp_id, entity, row_id)` are deleted; a device with an older cursor still
  receives the latest version because it has a higher `seq`.
- **Membership changes:** a role change or revocation bumps the member's
  `sync_epoch`; the server answers `409 resync` (role change: reset cursor to 0)
  or `403` (revoked: the device wipes the camp).
- **Camp purged:** `410 Gone` → the device wipes the camp.

Throughput limit by design: about 20–50 write transactions per second per camp
(serialised on the counter row). A camp needs fewer than one per second, even
at the departure-day peak.

### When sync runs

App start, foreground, connectivity regained (expo-network), 2 s after a local
write, every 15 s while foregrounded and online, pull-to-refresh, and an
Android data-only push hint after another device's push. No background polling;
`expo-background-task` (OS-scheduled, ≥ 15 min) only extends the notification
window and runs one sync if it gets time.

### Clocks and ids

- Ids: UUIDv7 generated on the device (`expo-crypto` randomness), so entries
  created offline on two devices never collide and sort by creation time.
- `occurred_at` is entered or defaulted by the user; `recorded_at` is the device
  clock; `received_at` is the server clock. The server rejects `recorded_at`
  more than 10 minutes in the future; the app warns if its clock differs from
  `serverTime` by more than 5 minutes.
- Schedules are wall-clock times in the camp's time zone; instants are computed
  by `packages/domain` (DST-safe), never by the device's own time zone.

### Local store

`expo-sqlite` with SQLCipher ([ADR-0012](0012-on-device-data-protection.md)),
Drizzle ORM for typed queries and bundled migrations, live queries for the UI.
Local-only tables: `outbox`, `sync_state` (cursor per camp), `sync_problems`,
`notification_schedule`, `document_blobs`, `settings`.

### Tests that prove it

- Property-based test (fast-check): random interleavings of offline mutations
  on two simulated devices against the real API and a real Postgres, random
  network failures (including "committed but response lost"), then full sync:
  both devices equal the server; every created entry exists exactly once;
  conflicts only for concurrent edits of mutable rows; double doses always
  flagged.
- Unit tests for slot state, rebase rule, backoff, compaction.
- Maestro flow on Android: airplane mode → record → reconnect → assert on the
  second device (manual on the iPhone in Expo Go).

## Consequences

- Positive: no extra service and no vendor shutdown in the off-season; every
  part is plain SQL and TypeScript a reviewer can read.
- Positive: the append-only model makes the audit trail free and the legal
  "health diary" story honest.
- Negative: about three engineer-days of careful work; the property test is
  not optional.
- Negative: no realtime; "within seconds" relies on foreground polling and the
  Android hint.

## Fallback

If the hand-written sync slips past its milestone by more than two days:
self-hosted PowerSync is not viable for free, so the fallback is a scope cut —
**pull of everything + push of append-only events only**, with child and plan
edits online-only. That keeps the airplane-mode demo intact.

## Links

- [expo-sqlite](https://docs.expo.dev/versions/latest/sdk/sqlite/)
- [expo-background-task](https://docs.expo.dev/versions/latest/sdk/background-task/)
- [Hyperdrive transaction-mode pooling](https://developers.cloudflare.com/hyperdrive/concepts/how-hyperdrive-works/)
