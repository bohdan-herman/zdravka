# QA — CRUD and list filters

QA-only pass of 2026-12-09 on `feat/build` (PR #8). Goal: every entity's
create / read / update / delete (or its append-only equivalent) works for the
right actors only, and every screen's list shows the right rows under any
filter, search, grouping and sort, with counts and badges equal to the list
lengths. The QA pass changed no application code; bugs were recorded as tests
marked as known failures. **Fix pass (same day):** all 13 bugs and G-5 are
fixed; their tests are plain `it(...)` now (see "Fixed" under each bug).

Sources of truth: `docs/02-architecture.md` (§ 5 data model, § 6 who can do
what, § 9 API), `docs/design/04-screens.md` (A1–A13, B1–B3),
`docs/03-roadmap.md`, `docs/01-brief.md` (US-01…US-24).

## How to read and rerun

**Result:**
- **pass**: a test proves the cell.
- **FAIL**: a test is marked as a known bug.
- **gap**: the spec names the operation, but no code path exists. No test was
  written; the gaps are listed under "Spec gaps".
- **device**: not testable without a phone.

**Known bugs** are marked in the test, so every suite stays green:
- Vitest: `it.fails(...)`
- Jest: `it.failing(...)`
- Each marker has a `// QA-<area>-<n>` comment that names the bug below.

When a bug is fixed, its marked test starts failing ("expected to fail"). Turn
it into a plain `it(...)`.

**Test file abbreviations** (all under the repo root):

| Short | File |
|---|---|
| QC | `apps/api/src/server/qa-crud.integration.test.ts` |
| QP | `apps/api/src/routes/qa-parents-reports.integration.test.ts` |
| CL | `apps/mobile/src/features/children/qa-children-list.test.ts` |
| CC | `apps/mobile/src/features/children/qa-child-card.test.ts` |
| TD | `apps/mobile/src/features/today/qa-today.test.ts` |
| IN | `apps/mobile/src/features/inbox/qa-inbox.test.ts` |
| DS | `apps/mobile/src/features/inbox/qa-departure-screen.test.tsx` |
| SS | `apps/mobile/src/sync/qa-sync-store.test.ts` |
| RT | `apps/mobile/src/sync/qa-sync-roundtrip.test.ts` (opt-in, see below) |
| DP | `packages/domain/src/qa-lists.property.test.ts` (fast-check) |
| WR | `apps/web/src/features/report/qa-report-view.test.ts` |
| WF | `apps/web/src/features/parent-form/qa-questionnaire.test.ts` |
| existing | a test that was already in the repo, cited by file and name |

**Test helpers.** The mobile tests run the app's own Drizzle queries against a
real SQLite database:
- `apps/mobile/src/test/local-db.ts` provides a `node:sqlite` stand-in for the
  sync `expo-sqlite` API, with the app's migrations applied.
- `apps/mobile/src/test/live-query.ts` makes `useLiveQuery` run synchronously.

**Separate database.** The integration suite reads the Hyperdrive
`localConnectionString` from `wrangler.jsonc`, which points at the dev
database `zdravka`. The QA runs used their own database instead, through
Wrangler's standard env override (no committed config changed):

```sh
docker exec zdravka-postgres-1 psql -U zdravka_owner -d postgres -c "create database zdravka_qa owner zdravka_owner"
DATABASE_URL=postgresql://zdravka_owner:zdravka_owner_local@localhost:56432/zdravka_qa pnpm exec prisma migrate deploy
cd apps/api && CLOUDFLARE_HYPERDRIVE_LOCAL_CONNECTION_STRING_HYPERDRIVE=postgresql://zdravka_app:zdravka_app_local@localhost:56432/zdravka_qa \
  pnpm exec vitest run --config vitest.integration.config.ts
```

**Device round trip (RT)** runs only when `QA_API_URL` is set. It needs a
second Worker on another port, pointed at the QA database:

```sh
# from apps/api; the persist directory is a temporary one
CLOUDFLARE_HYPERDRIVE_LOCAL_CONNECTION_STRING_HYPERDRIVE=postgresql://zdravka_app:zdravka_app_local@localhost:56432/zdravka_qa \
  pnpm exec wrangler dev --port 8799 --inspector-port 9339 --persist-to <tmp dir>
# from apps/mobile
QA_API_URL=http://127.0.0.1:8799 pnpm exec jest src/sync/qa-sync-roundtrip.test.ts
```

## Results

QA pass (before the fixes):

| Suite | Passed | Known-bug markers (pass as "expected fail") | Failed |
|---|---|---|---|
| Unit (Vitest, Node: domain, contracts, web) | 160 | 3 | 0 |
| API in workerd (no DB) | 48 | 0 | 0 |
| Integration (workerd + Postgres 18, `zdravka_qa`) | 153 | 8 | 0 |
| Mobile (jest-expo; 7 opt-in round-trip tests skipped) | 301 | 4 `it.failing` (3 bugs) | 0 |
| Device round trip (RT, opt-in, separate Worker on :8799) | 7 | 0 | 0 |

Fix pass (no known-bug markers left):

| Suite | Passed | Known-bug markers | Failed |
|---|---|---|---|
| Unit (Vitest, Node: domain, contracts, web) | 166 | 0 | 0 |
| API in workerd (no DB) | 50 | 0 | 0 |
| Integration (workerd + Postgres 18, `zdravka_qa` with the three new migrations) | 162 | 0 | 0 |
| Mobile (jest-expo; 7 opt-in round-trip tests skipped) | 305 | 0 | 0 |
| Device round trip (RT, opt-in) | not rerun | — | — |

Cell totals in the matrix below (after the fix pass):
- 146 pass (14 of them were FAIL, now fixed; 1 row added for G-5)
- 0 FAIL
- 5 gap
- 6 device
- 1 row only points at the Reports rows

Typecheck, ESLint (`--max-warnings 0`) and Prettier pass on every new file.

## 1. Entities × CRUD (server: API + RLS, device: local DB and sync)

Actors: M medic, L leader, X a member of another camp, P parent link,
A an anonymous session without a camp.

### Camps

| Operation | Case | Result | Evidence |
|---|---|---|---|
| create | A creates; idempotent id; date rules; quotas | pass | existing `routes/camps.integration.test.ts` › POST /camps (6 tests) |
| read | M and L list and read; the camp row reaches both in pull | pass | QC › camps › "lists and reads the camp for its medic and leader, and pulls the camp row to both" |
| read | X and A refused | pass | existing `tenant-isolation.integration.test.ts` › "camp A's medic can neither list nor read camp B", "a stranger without a camp is refused everywhere" |
| update | M edits name, dates, time zone (A13 *Tábor*) | gap | no `camp.update` mutation or route (G-1) |
| update | M publishes reports (sets `reports_published_at`) | pass | existing `documents.integration.test.ts` › reports; QP leader publish → 403 |
| delete | M closes the camp (A13 *close*) | gap | `closed_at` is never set (G-1) |
| delete | retention purge of a due camp: rows, files, links and members gone | pass | QP › "purges a camp past its retention: rows, files, links and members are gone" |
| delete | a camp that is not due is not purged | pass | existing `documents.integration.test.ts` › "refuses to purge a camp that is not due…" |

### Members and invites

| Operation | Case | Result | Evidence |
|---|---|---|---|
| create | M invites; L or M redeems; single use, expired, revoked, unknown token | pass | existing `camps.integration.test.ts` › invites (6 tests) |
| read | M and L list members | pass | QC › camps test |
| update | M changes a role; the last medic cannot be removed | pass | existing "lets a medic promote a leader and blocks removing the last medic" |
| update | L manages the team → refused | pass | existing "keeps leaders from managing the team" |
| delete | M revokes; the revoked device gets 403 on its next sync and wipes the camp | pass | existing "gives a revoked member 403…"; RT › "A revokes B: B's next sync is refused and B wipes the camp (403 → wipe)" |

### Children

| Operation | Case | Result | Evidence |
|---|---|---|---|
| create | M via `child.upsert` | pass | existing `sync.integration.test.ts` › "applies a child, its plan and doses…" |
| create | offline on the phone: in the list with the pending clock | pass | CL › "a child saved offline on this phone is in the list and marked pending (clock icon)" |
| create | L → forbidden | pass | existing `sync.integration.test.ts` leader test |
| read | M and L read the latest version | pass | QC › "creates, updates and marks a departure; medic and leader both read the latest version" |
| update | rename, departure; stale `baseVersion` → conflict | pass | QC (same test); existing "reports a stale edit as a conflict" |
| update | the edit on phone A reaches phone B with the next version | pass | RT › "an edit of the child on A (rename, departure) reaches B with the next version" |
| delete | through the API or sync | gap | QC › "has no delete: the sync contract refuses a child.delete mutation (400)" (G-3) |
| delete | in SQL: only M, only while no dose or diary record points at the child | pass | QC › "lets only the medic delete a child, and only while no dose or diary record points at it" |

### Medication plans

| Operation | Case | Result | Evidence |
|---|---|---|---|
| create | M | pass | existing `sync.integration.test.ts` push test |
| read | M and L | pass | QC › plans › "updates and discontinues a plan, reports a stale edit, and refuses moving it to another child" |
| update | edit, discontinue, stale edit, move to another child → invalid | pass | QC (same test) |
| create / update | L → forbidden | pass | existing `sync.integration.test.ts` leader test |
| create | offline on A → slot on B's *Dnes* | pass | RT › "a child and a plan added offline on A appear on B (Děti list and Dnes slot)" |

### Dose events (append-only), including undo and "not here"

| Operation | Case | Result | Evidence |
|---|---|---|---|
| create | absent → given → undone → refused → skipped on one slot, by M and L | pass | QC › "stores every status of one slot in order, for medic and leader alike" |
| create | the caller's re-send is idempotent; another user gets `id_taken` | pass | QC › "accepts the caller's re-send of a dose under a new mutation id once, and refuses it to others" |
| create | a dose that names another child's plan → `not_found` | pass | QC › "refuses a dose that names the plan of another child of the same camp" |
| update / delete | refused in SQL, even for M | pass | existing `tenant-isolation` append-only test; QC › "refuses DELETE of doses and UPDATE / DELETE of submissions and reviews, even for the medic" |
| undo | an `undone` record reopens the slot; history keeps both | pass | TD › "undo (an *undone* record) reopens the slot; the history keeps both records"; RT › "a dose given on B and undone on B is open on A…" |
| undo | after a mistaken refusal on a slot that another phone gave | pass (fixed, `1497fb5`) | TD › "undo after a mistaken refusal on a dose given on another phone raises no double-dose alert" (QA-MOB-2) |
| not here | *Není tu* stays outstanding; a later *given* on another phone wins on both phones | pass | TD › "given / refused / skipped are done; open and *není tu* stay outstanding"; RT › "*Není tu* on A then *given* on B…" |
| double dose | 2 or 3 devices *given* → one alert listing all; a `dose_review` resolves it | pass | TD › "two devices both *given*…", "three devices *given*…" |

### Diary entries and corrections (append-only)

| Operation | Case | Result | Evidence |
|---|---|---|---|
| create | M and L append | pass | existing `diary.integration.test.ts`; QC › "accepts a correction of a correction and keeps the whole chain in the pull" |
| correct | a correction of a correction; the whole chain is pulled | pass | QC (same test) |
| correct | a correction that points into another camp → rejected | pass | existing `diary.integration.test.ts` › "rejects a correction or follow-up pointing into another camp" |
| correct | a correction of **another child's** entry in the same camp | pass (fixed, `6f9989a`) | QC › "refuses a correction that supersedes an entry of another child" (QA-API-1) |
| correct | on the phone: the original stays, struck through, with the correction time | pass | CC › "a correction appended on this phone: the original stays, struck through with the correction time" |
| correct | from phone A, seen on phone B | pass | RT › "an entry and its correction from A show on B: original kept and marked, correction listed" |
| update / delete | refused in SQL | pass | existing `diary.integration.test.ts` › "never updates or deletes an entry…" |

### Tick checks and follow-ups

| Operation | Case | Result | Evidence |
|---|---|---|---|
| create | tick; day-3 and day-14 follow-ups; a follow-up of an injury → invalid | pass | QC › "records day-3 and day-14 follow-ups of a tick and refuses a follow-up of an injury" |
| create | a follow-up of **another child's** tick | pass (fixed, `6f9989a`) | QC › "refuses a follow-up of another child's tick" (QA-API-2) |
| create | a dose review that resolves **another child's** dose | pass (fixed, `6f9989a`) | QC › "refuses a dose review that resolves another child's dose" (QA-API-3) |
| read | checks due today or overdue show on *Dnes*; after-camp checks do not; a follow-up removes its check | pass | TD › "due today and overdue checks show, after-camp checks do not; follow-ups remove theirs" |
| update | a corrected tick: the checks follow the corrected date | pass | TD › "a corrected tick: checks follow the corrected date; a follow-up on the original still counts" |
| read | after-camp checks go to the report (*Na co dávat pozor*) | pass | WR › "lists a tick to watch only when its 14-day watch ends after the camp" |

### Documents

| Operation | Case | Result | Evidence |
|---|---|---|---|
| create | M photo: register, upload, audit | pass | existing `documents.integration.test.ts` › "stores a medic photo, audits upload and read, and keeps it from leaders" |
| create | P uploads, with limits | pass | existing `parent.integration.test.ts` |
| read | M downloads; L never sees documents in pull or `GET /files` | pass | existing (same test); CC › "a leader's card asks for no child… and gets nothing" |
| read | X refused | pass | existing `tenant-isolation` documents test |
| read | *Dokumenty · n* = the documents listed; deleted and other children's left out | pass | CC › "deleted and other children's documents are left out; newest first" |
| delete | M deletes a document (§ 9 `document.delete`) | gap | no mutation and no route (G-2) |
| delete | a server-side delete leaves the phone (pull) | pass | SS › "a document the server marks deleted leaves the child card list (deletedAt) and a delete change removes it" |

### Parent links

| Operation | Case | Result | Evidence |
|---|---|---|---|
| create | M creates; a new link replaces the old one; only M | pass | existing `parent.integration.test.ts` |
| read | P reads `/parent/context` | pass | existing `parent.integration.test.ts`; QP › "files a questionnaire…" |
| delete | M revokes once (a second revoke → 404); L → 403; X → 403/404; the sibling's link keeps working; only medic devices see the revocation | pass | QP › "revokes a link once, shows the revocation to medic devices only, and keeps other camps out" |
| delete | revoked, replaced and unknown tokens → 401 | pass | existing `parent.integration.test.ts` |

### Parent submissions, declarations and their reviews

| Operation | Case | Result | Evidence |
|---|---|---|---|
| create | questionnaire under the link's child; only M devices receive it | pass | QP › "files a questionnaire under the link's child, shows it to the medic only, and lets only this camp review it" |
| create | questionnaire after the camp has ended | pass (fixed, `0c0722f`) | QP › "refuses a questionnaire once the camp is over, as the parent context announces" (QA-API-4) |
| create | declaration date rule (camp time zone), idempotent retry, server-dated | pass | existing `parent.integration.test.ts`; DP › "declaration date rule: valid exactly on the departure day and the day before" |
| create | a submission that points at another link's document → refused | pass | existing `parent.integration.test.ts` |
| create | parent questionnaire → phone A's *Došlé* shows it unread; L never receives it | pass | RT › "a parent questionnaire reaches A's Došlé unread, a flag from A syncs; the leader never receives it" |
| update / delete | refused in SQL | pass | QC › SQL append-only test |
| review create | M appends reviews; both kept; X rejected; unknown submission → `not_found` | pass | QP submissions test; QC › "refuses a review of a submission the camp does not have" |
| review create | L → forbidden | pass | existing `parent.integration.test.ts` declaration test |
| review read | the latest review decides the inbox state | pass | IN › "the latest review decides: flagged then accepted leaves *Označené*" |

### Reports

| Operation | Case | Result | Evidence |
|---|---|---|---|
| create (publish) | M only; L → 403 | pass | existing `documents.integration.test.ts` › reports; QP |
| read | before publish → 403; wrong birth date → 403 with attempts left; lock after 5 | pass | existing `documents.integration.test.ts` › reports (4 tests) |
| read | only this child; hidden entries and dose reviews left out; a correction chain shown once; plain given / refused counts | pass | QP › "lists only this child's visible, current entries and counts plain given / refused doses" |
| read | a slot recorded refused, then given | pass (fixed, `071dd47`) | QP › "counts a corrected slot once, by its latest record (refused, then given)" (QA-API-5) |
| read | the undo of a refusal | pass (fixed, `071dd47`) | QP › "lets an undo cancel only its own slot (undo of a refusal)" (QA-API-6) |
| read | a double dose resolved as "one dose given" | pass (fixed, `071dd47`) | QP › "counts one given dose for a slot two phones recorded, once resolved as one dose" (QA-API-8) |
| read | an original whose correction is hidden from parents | pass (fixed, `071dd47`) | QP › "does not show an entry that was corrected, even when the correction is internal" (QA-API-7) |

### Retention purge and device wipe

| Operation | Case | Result | Evidence |
|---|---|---|---|
| delete (server) | purge of a due camp | pass | QP retention test; existing `retention/purge.test.ts` |
| read (server) | pull of a purged camp answers **410** `gone` (architecture § 8.4) | pass (fixed, `9a4344c`) | QP › "purges a camp past its retention…" (G-5) |
| delete (device) | 403 or 410 on push or pull wipes the camp's rows, outbox, problems and current camp; other camps untouched | pass | SS › "a %i on push or pull wipes the camp…" (403, 410) |
| delete (device) | a 500 never wipes | pass | SS › "a 500 never wipes anything" |
| delete (device) | a resync keeps photos not yet uploaded | pass | SS › "a resync keeps photos taken here that are not uploaded yet, and forgets synced rows" |
| delete (device) | 14 days after the camp ends, only with an empty outbox | pass | existing `apps/mobile/src/features/camp/retention.test.ts` |
| delete (device) | the wipe fires from `SyncProvider` on a real phone | device | timers and app lifecycle |

### Sync engine (cross-cutting)

| Operation | Case | Result | Evidence |
|---|---|---|---|
| pull | upserts, then deletes; the cursor moves | pass | SS › "upserts, then deletes; moves the cursor and the last-sync time" |
| pull | a pending local edit is not overwritten (rebase rule) | pass | SS › "the rebase rule: a row with a pending local edit is not overwritten by an older server row" |
| push / pull | random interleavings and lost answers (1,000 runs) | pass | existing `sync.property.integration.test.ts` |
| pull | medic-only rows never reach a leader | pass | existing `tenant-isolation` › "a leader's pull never carries medic-only changes" |

## 2. Screens × lists, filters, search, grouping, sorting, counts

### *Dnes* (A1): rounds and slot states

| Filter / case | Result | Evidence |
|---|---|---|
| no plans → empty state | pass | TD › "no plans: no rounds, hasPlans false (first-run empty)" |
| current round first, later rounds by time, PRN gives no slot | pass | TD › "groups today's slots into rounds: current first, later rounds by time; PRN has no slot" |
| overdue (> 30 min, open) before current | pass | TD › "a round > 30 min late with open doses is overdue and listed before the current one" |
| only one current round; a finished round goes last as done | pass | TD › "only one round is current; a finished round goes to the end as done" |
| plan dates and discontinued plans | pass | TD › "a plan outside its dates or discontinued earlier gives no slot today" |
| a departed child keeps earlier slots, drops later ones | pass | TD › "a child who left keeps earlier slots and drops later ones (rounds exclude them)" |
| a 00:30 round belongs to its own date | pass | TD › "a 00:30 round belongs to its own date (midnight edge)" |
| done count (ring) = given + refused + skipped | pass | TD › "given / refused / skipped are done…" |
| the latest record wins | pass | TD › "a later record wins (correction after the undo window): refused → given" |
| a double dose from two days ago is not alerted | pass | TD › "a double dose two days ago is no longer an alert on Dnes" |
| undo after another phone's *given* | pass (fixed, `1497fb5`) | QA-MOB-2 (above) |
| leader *Moje oddíly* filter | gap | deferred in roadmap M3 (G-4) |
| swipe thresholds, haptics, ring animation, notification tap | device | gestures and OS |

### *Děti* (A7): groups, sort, search, count

| Filter / case | Result | Evidence |
|---|---|---|
| 0 children → empty | pass | CL › "0 children: no rows, count 0 (first-run empty state)" |
| only this camp's children; the count equals the rows without a query | pass | CL › "lists only this camp's children; the count equals the rows without a query" |
| sections by group in Czech order; ungrouped last; a group of one | pass | CL › "a group with one child is a section with one row; ungrouped children come last"; existing `child-list.test.ts` |
| sort by surname with Czech collation (C < Č < H < Ch < Š) | pass | CL › "by surname follows Czech collation (C < Č < H < Ch < Š)"; DP › "follows the Czech alphabet…" and "is a consistent order…" |
| Czech collation on Hermes (Android, iOS) | device | Hermes `Intl.Collator('cs')` |
| search "stastna", "STASTNA", "šťast", "astn", group "lisky", padded query, no hit | pass | CL › `"%s" finds %j` (13 cases); DP › "matches "Šťastná" from "stastna"…" |
| search: any substring, any case, with or without diacritics (property) | pass | DP › "finds a child by any part of a name, whatever the case and the diacritics" |
| search: no false positives (property) | pass | DP › "never finds a child whose fields do not contain the query (no false positives)" |
| search: an empty or blank query shows everyone | pass | CL › "an empty or blank query shows everyone" |
| search: full name "Tomáš Novák" / "tomas novak" | pass (fixed, `664dc43`) | CL › "a full-name query "Tomáš Novák"…" and "…without diacritics "tomas novak"…"; DP › "finds a child by the full name the row shows" (QA-MOB-1) |
| every query × both sorts (15 × 2 over 48 children) = brute force; sections partition the result | pass | CL › "every query and sort: exactly the matching children, once each; sections partition them" |
| same-name children | pass | CL › "same-name children are two rows with their own ids" |
| no allergies → *bez alergií* | pass | CL › "children without allergies say so (null → *bez alergií*); blank allergies too" |
| pill for medicines today (active, PRN, ended, discontinued, future plans) | pass | CL › "the pill (medicines today) only for a scheduled plan active today"; DP › "a plan applies exactly on the days…" |
| a departed child stays with *Odjezd* | pass | CL › "a departed child stays in the list with *Odjezd* (departedAt kept)" |
| ~1000 children | pass | CL › "~1000 children: every child once, sections sorted, count equals the rows" |
| a long Czech name kept whole (the UI truncates) | pass | CL › "a long Czech name is kept whole in the row (the UI truncates, not the data)" |
| FlashList sticky headers, truncation at 200 % text | device | native list |

### *Došlé* (A11): Nepřečtené / Vše / Označené and the tab badge

| Filter / case | Result | Evidence |
|---|---|---|
| 0 submissions: every filter empty, no badge | pass | IN › "0 submissions: every filter empty, no badge" |
| each state in its filter; label counts = list lengths; newest first; badge = unread | pass | IN › "each state lands in its filter; counts equal list lengths; newest first; the badge is the unread count" |
| the latest review decides | pass | IN › "the latest review decides: flagged then accepted leaves *Označené*" |
| a review written on this phone leaves *Nepřečtené* | pass | IN › "a review written on this phone (appendReview) moves the item out of Nepřečtené" |
| a staged triage shows at once; the row stays 1 s | pass | IN › "a staged triage shows at once; the row stays in Nepřečtené until settled" |
| another camp's or a removed child's submissions: not listed, not counted | pass | IN › "another camp's and a removed child's submissions are not listed nor counted" |
| a parent submits twice: both shown, *nahrazuje* | pass | IN › "a parent who submits twice: both shown, the newer marks what it replaces" |
| ~1000 submissions: filter, label count and badge (99+) agree | pass | IN › "~1000 submissions: the unread filter, its label count and the badge agree" |
| in the declaration window: badge = children without a valid declaration = missing + too early rows | pass | IN › "in the window the badge counts children without a valid declaration; = missing + too early rows" |
| window bounds: the day before and the departure day are in; two days before is out | pass | IN › "the day before departure is in the window too; two days before is not (unread badge)" |
| the badge drawn by the native tab bar | device | existing `TabsLayout.test.tsx` covers the value |

### Child card (A8): segments and timeline

| Filter / case | Result | Evidence |
|---|---|---|
| a new child: empty *Deník* | pass | CC › "a new child: an empty timeline (first-run empty state)" |
| doses: only the latest record per slot; undone and *není tu* not listed | pass | CC › "doses: only the latest record per slot; undone and *není tu* are not listed" |
| newest first under camp-day headers | pass | CC › "entries and doses are newest first under camp-day headers (Dnes first)" |
| another child's entries never show | pass | CC › "another child's entries never show" |
| keyset paging over 120 entries, each entry once | pass | CC › "paging: … first, the rest on loadMore; every entry once" |
| *Tělo · n* = pins; a moved pin counted once | pass | CC › "only entries with a place count; a moved pin is counted once at its corrected place" |
| *Tělo* after a correction that removes the place | pass (fixed, `855b3ab`) | CC › "a correction without a place removes the pin (Tělo · 0)" (QA-MOB-3) |
| *Dokumenty · n* = documents listed | pass | CC › "deleted and other children's documents are left out; newest first" |
| leader: no documents | pass | CC › "a leader's card asks for no child… and gets nothing" |

### Departure board (A12, US-17)

| Filter / case | Result | Evidence |
|---|---|---|
| every child once; missing first; status from the latest kept declaration; counts sum to the children (property) | pass | DP › "lists every child once, missing first, and its status comes from its latest kept declaration" |
| a newer declaration replaces an older one | pass | IN › "a newer declaration replaces an older one for the board" |
| 0 children | pass | IN › "0 children: an empty board and a zero badge in the window"; DS › "no children: the empty board copy" |
| rendered: big numbers = group headers = rows; *Platná* collapsed | pass | DS › "missing / too early / valid: big numbers, group headers and rows agree; valid collapsed" |
| search hidden at 20 rows, shown at 21; filters; *Nikdo takový…* | pass | DS › "20 rows: no search field; 21 rows: the field filters and the empty result says so" |
| search by name, full name and group, without diacritics | pass | IN › "search (shown above 20 rows) finds by name, full name and group without diacritics; groups keep their counts" |
| all valid: *n / n* | pass | DS › "all valid: *n / n · Všechna prohlášení jsou platná.*" |
| links sent and opened (revoked excluded) | pass | IN › "links sent and opened count only active links (before the window line)" |

### Report `/r` (B3)

| Filter / case | Result | Evidence |
|---|---|---|
| no records: empty lists, zero counts | pass | WR › "shows nothing and counts zero for a child without records" |
| every entry once across the pins and the list, all kind mixes; counts = lists | pass | WR › "shows every entry exactly once across the pins and the list, for every mix of kinds" |
| two ticks found at once → two pins | pass | WR › "keeps two ticks found at once (A5 *Přidat další klíště*: same child and time) as two pins" |
| an unplaced and a placed injury with the same time and summary | pass (fixed, `a74d4f7`) | WR › "lists an injury without a place even when a pinned injury has the same time and summary" (QA-WEB-1) |
| doses given summed over medicines, PRN included | pass | WR › "counts the doses given over all medicines, PRN included" |
| ~1000 entries | pass | WR › "copes with ~1000 entries: one pin number per placed entry, nothing lost" |
| server data behind the page | see Reports above (QA-API-5…8) | QP |

### Parent form `/f` (B1, B2)

| Filter / case | Result | Evidence |
|---|---|---|
| 1–10 medicines sent in order; PRN without times | pass | WF › "sends every medicine the parent listed, in order, up to the cap of ten" |
| "takes no medicines" drops the list | pass | WF › "sends no medicines when "takes no medicines" is ticked, whatever is left in the list" |
| only stored documents sent (32 upload-state mixes) | pass | WF › "sends exactly the stored documents, for every mix of upload states" |
| long Czech names; empty allergies | pass | WF › "keeps long Czech names and empty allergies valid" |
| a phone the form accepts is valid for the contract | pass (fixed, `0b226b0`) | WF › "every phone the form accepts is accepted by the contract" (QA-WEB-2) |
| draft survives reload; 24 h expiry | pass | existing `draft.test.ts` › "restores a draft for 24 hours, then forgets it" |
| signature, one-handed use, slow 3G | device | covered by the Playwright e2e suite, not run in this pass (the author was testing on the phone) |

## Bugs found

Ranked by severity. Each bug had a test marked as failing; after the fix pass it is a plain test.

### QA-API-5: the report counts a re-recorded slot twice (major)

- **Fixed:** `071dd47`. The report counts each slot once, by the slot state *Dnes* uses (`slotState` from `packages/domain`).
- **Steps:** record a slot as refused, then as given (US-06: "the latest
  record wins"). Publish the reports and open `/r`.
- **Expected:** given 1, refused 0.
- **Actual:** given 1, refused 1.
- **Suspected cause:** `apps/api/src/server/reports/reports.ts:53-63`.
  `doseCounts` counts events, not each slot's latest state.
- **Test:** QP › "counts a corrected slot once, by its latest record (refused,
  then given)"
- **Failing assertion:** `toMatchObject({ given: 1, refused: 0 })` received `{ given: 1, refused: 1 }`

### QA-API-6: the undo of a refusal takes away a given dose in the report (major)

- **Fixed:** `071dd47`. An `undone` cancels only its own phone's record of that slot.
- **Steps:** slot 1 given; slot 2 refused, then undone.
- **Expected:** given 1, refused 0.
- **Actual:** given 0, refused 1.
- **Suspected cause:** `reports.ts:60`. An `undone` always subtracts one
  *given*, whatever slot and status it undoes.
- **Test:** QP › "lets an undo cancel only its own slot (undo of a refusal)"

### QA-API-8: a double dose resolved as "one dose" still reports 2 given (major)

- **Fixed:** `071dd47`. The medic's latest dose review decides: one or two doses. Until then, every phone's dose counts.
- **Steps:** two phones record *given* for the same slot. The medic resolves
  the alert as *Podána jedna dávka*.
- **Expected:** given 1.
- **Actual:** given 2.
- **Suspected cause:** `reports.ts:53-63`, the same root cause as QA-API-5;
  the `dose_review` outcome is ignored.
- **Test:** QP › "counts one given dose for a slot two phones recorded, once
  resolved as one dose"

### QA-API-7: the parent sees the wrong original when its correction is internal (major)

- **Fixed:** `071dd47`. Migration `20261209235100_m8_report_hidden_facts` adds `app.report_superseded_entry_ids()` and `app.report_dose_reviews()`. They are SECURITY DEFINER and scoped to the link's child. They return only ids and outcomes, never text.
- **Steps:** entry *Zlomená ruka*, visible to parents. A correction *Jen
  naražená ruka* with *Rodiče uvidí ve zprávě* off. Publish.
- **Expected:** the original is not shown.
- **Actual:** the report shows *Zlomená ruka*.
- **Suspected cause:** `reports.ts:128` filters on `parentVisible: true` before
  `currentEntries` (`reports.ts:151`), so the hidden correction no longer
  supersedes the original.
- **Test:** QP › "does not show an entry that was corrected, even when the
  correction is internal"
- **Failing assertion:** `expected ['Zlomená ruka'] to not include 'Zlomená ruka'`

### QA-API-1: a correction can supersede another child's entry (major, data integrity)

- **Fixed:** `6f9989a`. The push compares the child of the referenced row. Migration `20261209235000_m8_same_child_references` makes the trigger check the child too. A new SQL test as `zdravka_app` proves the trigger.
- **Steps:** an injury for Anna. Then an entry for Tomáš whose `supersedesId`
  is Anna's entry (same camp).
- **Expected:** `rejected`.
- **Actual:** `applied`. Anna's entry is now marked as corrected by Tomáš's
  entry.
- **Suspected cause:**
  - `apps/api/src/server/sync/push.ts:100` checks only that the target exists
    in the camp; the child id that `references.ts` loads is never compared.
  - The trigger in `prisma/migrations/20261209090000_m1_rls_baseline/migration.sql:146-148`
    also checks only the camp.
- **Test:** QC › "refuses a correction that supersedes an entry of another
  child"
- **Failing assertion:** `expected ['applied'] to deeply equal ['rejected']`

### QA-MOB-1: *Děti* search finds nobody by full name (major, A7)

- **Fixed:** `664dc43`. Every word of the query must match some field.
- **Steps:** type *Tomáš Novák* or *tomas novak* in the search on *Děti*.
- **Expected:** the child, whose row shows exactly that text.
- **Actual:** *Nikdo se jménem „Tomáš Novák" není.*
- **Suspected cause:** `packages/domain/src/children.ts:15-19`. `matchesSearch`
  matches the whole query against each field separately. It is called from
  `apps/mobile/src/features/children/child-list.ts:71`. The departure board's
  own search joins the fields, so it works there.
- **Tests:**
  - CL › "a full-name query "Tomáš Novák" (as the row shows it) finds the
    child"
  - CL › "a full-name query without diacritics "tomas novak" finds the child"
  - DP › "finds a child by the full name the row shows, "First Last""
    (counterexample `{firstName: "Aa", lastName: "Aa"}`)
- **Failing assertion:** `expect(found('Tomáš Novák')).toEqual(['Tomáš Novák'])` received `[]`

### QA-MOB-2: undo raises a false double-dose alert (major, safety UI)

- **Fixed:** `1497fb5`. *Zpět* always appends `undone` (`undoDose`). `slotState` cancels the latest record of the same device, so the slot shows what stood before. ADR-0009 records the changed rule. The test now uses the real undo (`undoDose`) instead of re-recording *given*.
- **Steps:** phone B records *given*, which syncs to phone A. On A, swipe
  *refused* on that slot by mistake, then tap *Zpět*.
- **Expected:** the slot is *given*, with no alert.
- **Actual:** the undo writes a new *given* from phone A. Two devices now say
  *given*, so *Možná dvojitá dávka* appears.
- **Suspected cause:**
  - `apps/mobile/src/features/today/TodayScreen.tsx:306`: the undo re-records
    the previous status as this device's own record instead of an `undone`.
  - `packages/domain/src/rounds/slot-state.ts:42-46`: the double-dose rule
    takes each device's latest record.
- **Test:** TD › "undo after a mistaken refusal on a dose given on another
  phone raises no double-dose alert"
- **Failing assertion:** `expect(data.alerts).toEqual([])` received 1 alert

### QA-API-2: a tick follow-up can point at another child's tick (minor, data integrity)

- **Fixed:** `6f9989a` (with QA-API-1).
- **Steps:** the same as QA-API-1, with a `follow_up` whose `followUpOfId` is
  another child's tick.
- **Suspected cause:** `push.ts:101`; the trigger at `migration.sql:150-153`
  checks the camp and the kind, not the child.
- **Test:** QC › "refuses a follow-up of another child's tick"

### QA-API-3: a dose review can resolve another child's dose (minor, data integrity)

- **Fixed:** `6f9989a` (with QA-API-1).
- **Suspected cause:** `push.ts:102`; the trigger at `migration.sql:155-157`.
- **Test:** QC › "refuses a dose review that resolves another child's dose"

### QA-API-4: a questionnaire is accepted after the camp has ended (minor)

- **Fixed:** `0c0722f`. The submission endpoint and `/parent/context` share one rule (`campRunning`). The answer is 409 `camp_closed`.
- **Steps:** a camp that ended 2 days ago. The parent posts a questionnaire.
- **Expected:** a 4xx. `/parent/context` already reports the questionnaire as
  closed.
- **Actual:** 201, and the item lands in *Došlé*.
- **Suspected cause:** `apps/api/src/server/parents/parent.ts:197` checks only
  `closedAt`. The context computes "camp over" at `parent.ts:90`.
- **Test:** QP › "refuses a questionnaire once the camp is over, as the parent
  context announces"
- **Failing assertion:** `expected 201 to be greater than or equal to 400`

### QA-MOB-3: *Tělo* keeps a pin that a correction removed (minor)

- **Fixed:** `855b3ab`. The pin query also reads corrections without a place.
- **Steps:** an injury with a place. Correct it to an injury without a place.
- **Expected:** *Tělo · 0*.
- **Actual:** the old pin stays.
- **Suspected cause:** `apps/mobile/src/features/children/ChildBody.tsx:19-28`.
  `useBodyPins` reads only entries that have a place, so it never sees the
  correction.
- **Test:** CC › "a correction without a place removes the pin (Tělo · 0)"
- **Failing assertion:** `toHaveLength(0)` received length 1

### QA-WEB-1: an unplaced entry disappears from `/r` next to a pinned twin (minor)

- **Fixed:** `a74d4f7`. Both lists use one predicate per entry.
- **Steps:** two injuries at the same time with the same summary
  (*Odřenina*): one with a place on the body map, one without.
- **Expected:** both are listed, and the count says 2 injuries.
- **Actual:** the unplaced one is missing from the list, though the count says
  2.
- **Suspected cause:** `apps/web/src/features/report/report-view.ts:24-28`.
  `otherEntries` matches entries by time and summary instead of by identity.
- **Test:** WR › "lists an injury without a place even when a pinned injury
  has the same time and summary"
- **Failing assertion:** `expected [ { kind: 'injury', … } ] to have a length of 2 but got 1`

### QA-WEB-2: the form accepts phone numbers the API refuses (minor)

- **Fixed:** `0b226b0`. The payload collapses runs of spaces, or sends digits only when the number is still too long (`phoneForPayload`).
- **Steps:** on `/f`, enter *+420  777  123  456* (double spaces, as pasted)
  or *7 7 7 1 2 3 4 5 6*, and finish the form.
- **Expected:** a field error on step 1, or the number is accepted.
- **Actual:** the step passes, then the send fails with the generic
  *rejected* message. `toPayload` throws a ZodError: the contract allows at
  most 16 characters after the `+`, and the form counts only digits.
- **Suspected cause:** `apps/web/src/features/parent-form/questionnaire.ts:71-74`
  against `packages/contracts/src/parents.ts:76-79`.
- **Test:** WF › "every phone the form accepts is accepted by the contract"
- **Failing assertion:** `+420  777  123  456: expected [Function] to not throw an error but '[…' was thrown`

## Spec gaps (no code path; no failing test written)

- **G-1:** camp edit and close (A13 *Tábor*: name, dates, time zone; close).
  - § 9 lists a `camp.update` mutation, but there is no such mutation or route.
  - `closed_at` is never set, so the `camp_closed` rejection can never happen.
- **G-2:** document delete (§ 9 `document.delete`): no mutation and no route.
  Phones already handle a server-side delete (SS).
- **G-3:** removing a child.
  - No API path exists, though RLS allows the medic's delete (QC SQL test).
  - The A8 state *Dítě bylo z tábora odebráno* can therefore not happen.
- **G-4:** the leader filter *Moje oddíly* on *Dnes* (A1). It is deferred in
  roadmap M3, and the deferral is recorded there.
- **G-5 (fixed, `9a4344c`):** a purged camp answered pull with **403**, not the **410** of
  architecture § 8.4.
  - Phones wipe on both codes, and `RemovedScreen` shows one text for both
    causes, so users see no difference.
  - The status is still a contract deviation.

## Observations (no bug filed)

- **Count on *Děti*.** The count is the camp total and does not change while
  searching. This matches A7 ("count (*46*)"). The empty result copy carries
  the query.
- **Group names differ only in case.** "Vydry" and "vydry" become two sections
  on *Děti*.
- **Departure board order.** Within each status, the rows are in database
  order, not sorted by name. A12 specifies only "missing first".
- **A declaration dated after departure is shown as *Příliš brzy*.** This can
  happen only if the camp's start date moves earlier after signing. The server
  accepts only dates inside the window.
- **Undo on the server.** It is the append-only `undone` status (migration
  `20261209130000_m3_dose_undone`). The device, the API and the report now
  share one rule: an `undone` cancels its own phone's record (QA-MOB-2,
  QA-API-6).
