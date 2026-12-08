# Zdravka — product brief

> Stage: ARCHITECT · Date: 2026-12-08 · Status: approved by the author at the
> architecture gate (2026-12-08). Architecture:
> [`02-architecture.md`](02-architecture.md). Roadmap: [`03-roadmap.md`](03-roadmap.md).

**One line:** an offline-first phone app for the medic of a children's camp:
medication rounds with on-device reminders, injuries and tick bites on a body
map, the parents' health questionnaires and declarations arriving in an inbox,
and a health report for every family at the end — all working for two weeks
in a forest with no signal.

**All data in this project is fictional.** No real child's data is ever
entered, seeded or shown. The README, the privacy policy and the app's demo
banner say so.

## 1. Problem

Czech law (Act 258/2000 Sb., §§ 8–11; decree 106/2001 Sb.) makes the camp
medic (*zdravotník*) keep a health diary, hold every child's health
certificate and the guardians' infection-free declaration (signed no earlier
than the day before departure), be reachable 24 hours a day, inform guardians
about every health problem, and keep the records for 6 months after the camp.
In the 2025 season, inspectors found health documentation to be the second
most common deficiency at camps (28 cases, after catering with 37).

Today this is a paper diary, a paper medication sheet and a spreadsheet. They
get wet, live in one tent, cannot remind anyone of anything, and cannot answer
the parents' question on the last day: "was anything wrong?".

### Evidence

- **The law.** Act 258/2000 Sb. defines a camp as 30 or more children under
  15 for more than 5 days (§ 8). It requires a guardian's infection-free
  declaration no older than one day before departure (§ 9(3)), a qualified
  medic reachable 24 hours a day (§ 11(1)(a, b)), keeping the health diary,
  participant list, declarations and certificate extracts for 6 months
  (§ 11(1)(e)), and informing guardians about every health problem
  (§ 11(1)(f)) ([zákon 258/2000 Sb.](https://www.zakonyprolidi.cz/cs/2000-258)).
  Decree 106/2001 Sb. (version in force since 1 January 2026) sets the medic
  course, which includes keeping the diary, and requires medicines and health
  records to be locked away from children
  ([vyhláška 106/2001 Sb.](https://www.zakonyprolidi.cz/cs/2001-106)).
- **The scale.** The 2026 season had 2,608 camps, 3,567 runs and 204,770
  children; hygiene officers made 1,364 inspections, with health documentation
  among the deficiency areas
  ([Ministry of Health, Sep 2026](https://mzd.gov.cz/tiskove-centrum-mz/hygienici-letos-provedli-pres-1-300-kontrol-detskych-taboru-sezonu-hodnoti-jako-klidnou/)).
  Mid-season 2025: 28 deficiencies in health documentation, second only to
  catering ([Ministry of Health, 2025 season](https://mzd.gov.cz/letni-detska-rekreace-sezona-2025/)).
- **Ticks.** Medics record the place and day of every bite because illness can
  appear weeks later; some camps send the records to parents after the camp,
  others draw on a body outline
  ([CNN Prima News](https://cnn.iprima.cz/nechtena-upominka-z-tabora-zdravi-ditete-mapuje-specialni-denik-chrani-pred-bezradnosti-483302),
  [TN Nova](https://tn.nova.cz/zpravodajstvi/clanek/103373-klistata-utoci-deti-se-vraceji-z-taboru-se-zdravotnim-denickem)).
- **No tool for the medic.** Scouting (Junák) requires a 40-hour medic course
  renewed every four years, but no software; medics carry a printed diary
  ([Junák course](https://krizovatka.skaut.cz/vzdelavani/zkousky-kvalifikace/kurz-zdravotnik-zotavovacich-akci-zza.pdf?preview=1)).

### Existing products

| Product | What it does | How Zdravka differs |
|---|---|---|
| [CampDoc](https://www.campdoc.com/electronic-health-record/) (US) | Web-based health records and medication log for camps; a [G2 review](https://www.g2.com/products/campdoc/reviews?page=6) asks for an offline mode | Offline-first by design, built for a volunteer medic, Czech legal rules (declaration window, 6-month retention), parent flow on departure day |
| CampMinder, UltraCamp (US) | Camp management suites with health modules | Large business systems, not a medic's tool |
| skautIS (Junák) | Camp registration and reporting | Holds no medical records |
| Paper diary + spreadsheet | The Czech status quo | — |

## 2. Personas

| Persona | Context | What they need |
|---|---|---|
| **Tereza, 21 — camp medic** (primary) | Medical student, volunteer medic of a scout camp: 46 children aged 7–15, 14 days in tents, weak signal, power from a solar bank | Never miss a dose; log an incident in seconds with exact place and time; know who is missing a declaration; hand over a clean report; keep the law without paperwork |
| **Jana, 24 — group leader** (secondary) | Takes half the children on a day hike; carries an inhaler and an antihistamine | See allergies and today's doses of her children; record a dose or an incident on her own phone; have it reach Tereza's phone when either phone sees signal |
| **Petra, 38 — parent** (web only) | Fills things in on her phone, at work or at the bus stop, on a slow connection | A short form that keeps her draft, a photo upload of the certificate, a finger signature at the bus, and a clear report after the camp |
| **Reviewer** (portfolio) | Five minutes, often on a laptop, sometimes with an Android phone | A video, a web part to try, an APK to install, and a demo camp that is full of believable data |

## 3. Jobs to be done

1. **When** it is dose time, **I want** to give the right medicine to the right
   child and record it, even with no signal, **so that** nothing is missed or
   given twice.
2. **When** a child is hurt, ill or has a tick, **I want** to record what, where
   on the body and when in a few taps, **so that** the follow-up checks happen
   and the parents learn about it.
3. **When** the bus is leaving, **I want** to see who still lacks a valid
   declaration and what changed in each child's health, **so that** no child
   boards without it.
4. **When** the camp ends, **I want** every family to get a health summary and
   the records to be kept for the legal period and then deleted, **so that**
   the law is met without extra work.
5. **(Parent) When** my child goes to camp, **I want** to tell the medic about
   their health and medicines from my phone and later see what happened,
   **so that** I do not have to ask in the bus queue.

## 4. User stories and acceptance criteria

IDs are referenced by the roadmap and the tests. "Offline" means airplane mode.

### Camp and team

- **US-01 Create a camp without an e-mail or a password.**
  - The medic enters a display name, camp name, dates and time zone
    (default `Europe/Prague`) and gets a camp in which they are the medic.
  - No e-mail, phone number or password is collected. The account lives on the
    device (anonymous account, [ADR-0006](adr/0006-auth-better-auth-device-accounts.md)).
  - Needs a connection once; the camp then works offline.
- **US-02 Invite a leader with a QR code.**
  - The medic shows a QR code (valid 24 h, single use by default); the leader
    scans it in the app and joins with the *leader* role.
  - The medic can revoke a member; a revoked device gets `403` on its next sync
    and wipes that camp's local data.
- **US-03 Add children.** The medic adds a child with first and last name,
  birth date, group, guardian name and phone, insurer code, allergies and
  chronic conditions. Works offline. (CSV roster import is *later*.)

### Medication

- **US-04 Medication plan.** The medic adds a plan: medicine, dose text, route,
  times of day (camp time zone), start and end date, or "as needed" (PRN).
  Works offline. No dose calculation is offered — the app records what the
  parent or doctor prescribed.
- **US-05 Round reminder.** At a round's time a local notification fires on
  every device with reminders enabled ("07:30 · Ranní léky: 3 děti"), offline,
  with the app closed. Tapping it opens *Today* at that round. The notification
  text contains no child names or health details.
  The 48-hour reminder window is extended in the background on Android (APK)
  and whenever the app opens or comes to the foreground (both platforms; the
  only way on iOS, where the app runs in Expo Go).
- **US-06 Record a dose by swipe.** Swipe right = *given*, left = *refused*,
  long swipe left = *not here*. A haptic tick marks the threshold; the round's
  progress ring fills. An *Undo* toast is shown for 5 s; after that a mistake
  is corrected by recording the slot again (the latest record wins, history
  keeps both).
- **US-07 Not here.** *Not here* keeps the slot open and schedules a one-off
  re-reminder after 60 min by default; the interval is a per-device setting
  (30 / 60 / 120 min) and applies to pending re-reminders when changed.
- **US-08 Double dose detection.** If two devices record *given* for the same
  slot (both offline), after sync the slot shows a red *Possible double dose*
  card with both names and times. The medic resolves it by adding a note; the
  card then shows as resolved. No record is deleted.

### Diary and ticks

- **US-09 Log an incident.** Injury, illness or observation in at most three
  taps plus free text; time defaults to now and can be changed. Works offline.
- **US-10 Log a tick on the body map.** Long-press on a front or back body
  outline drops a pin; the region name is filled in ("levé koleno"). Day-3 and
  day-14 checks appear in *Today* on the right dates. Checks due after the camp
  ends move to the parent report.
- **US-11 Correct an entry.** A correction is a new entry that points at the
  original. The original stays visible, marked *corrected*. Entries are never
  edited or deleted (except by the retention purge).
- **US-12 Child card.** A critical strip (allergies, current medicines,
  insurer, guardian phone with a call button) is always at the top; below it
  the timeline of entries and doses, the body map with all pins, and the
  documents.

### Parents and inbox

- **US-13 Parent link.** The medic creates one link per child (needs a
  connection) and shares it through the system share sheet. The secret part of
  the link is in the URL fragment, so it never reaches server logs.
- **US-14 Health questionnaire (mobile web).** The parent fills allergies,
  conditions, medicines with times, insurer and guardian phone, and uploads a
  photo of the health certificate. The draft survives reload and a killed tab;
  photos are compressed on the phone; the form works on a slow 3G connection
  and one-handed.
- **US-15 Infection-free declaration.** The parent signs with a finger and a
  typed name. The server accepts it only on the departure day or the day before
  (camp time zone).
- **US-16 Inbox (Došlé).** New submissions appear in the medic's inbox with an
  unread state; on Android a push notification "Došlé: 1 nové" arrives when the
  phone is online. Swipe *accept* (opens the child card or plan editor
  prefilled with the parent's data), *dismiss*, or *flag*.
- **US-17 Departure board.** A dedicated *Tabule odjezdu* screen, opened from
  the inbox, lists every child's declaration status for the departure day:
  valid / missing / signed too early, missing first, with a count badge on the
  inbox tab. It works offline from the last sync.

### Documents and report

- **US-18 Documents.** The medic photographs a paper document (certificate,
  insurance card) into the child's documents. Documents uploaded by parents
  appear there too. Leaders never receive documents. Medic devices download
  all the camp's documents after sync (on Wi-Fi or on request) into the
  encrypted database, so certificates and insurance cards are available offline
  (for example at a hospital); photos taken on the phone stay there until
  uploaded.
- **US-19 Parent report.** After the camp the medic publishes reports. The
  parent's same link then shows a printable report: entries, doses given,
  ticks with the body map and what to watch for. Opening the report needs the
  child's birth date in addition to the link.

### Security and privacy

- **US-20 App lock.** The app asks for Face ID / fingerprint / device passcode
  on start and after 5 min in the background; the app switcher shows a blurred
  cover. In the Android build the local database is encrypted (SQLCipher) and
  the app refuses to start without it. In Expo Go on iOS encryption and Face ID
  are unavailable: the app detects this at runtime, shows a persistent
  *Nešifrovaný demo režim* banner and allows only demo camps.
- **US-21 Retention.** The server deletes a camp with all its data and files
  6 months after the camp ends; devices wipe a camp 14 days after it ends if
  nothing is waiting to sync.
- **US-22 Delete account.** Settings → *Delete account* removes the account and
  its device sessions (App Store guideline 5.1.1(v)). If the user is the last
  medic of a camp, they must first hand over or close the camp.

### Demo

- **US-23 Demo camp in the app.** *Vyzkoušet demo* creates a private copy of the
  fictional camp "Bobří řeka 2026" (46 children, five days of history, today's
  rounds) in under 5 s. The reviewer can create a parent link and open it on a
  laptop to watch the submission arrive in the inbox. On iOS the demo runs in
  Expo Go on the author's iPhone only: Expo Go cannot open a project owned by
  another account, so iPhone reviewers get the video and the web pages.
- **US-24 Parent form on the web, no install.** The landing page lets a visitor
  open the parent form for a fictional child (Turnstile check, rate-limited,
  demo camp expires after 24 h).

## 5. MVP scope

**In:** US-01 … US-24, Czech UI, the Android APK, the app running in Expo Go
on iOS, the
landing page with video, the parent web form and report, the privacy policy,
store-ready build configuration (see [ADR-0010](adr/0010-build-and-release-store-ready.md)).

**Scope approved at the gate (2026-12-08).** The author kept the full scope,
including the five items an earlier draft proposed to postpone (offline copies
of documents, background extension of the reminder window, the web-only demo
form, a configurable re-reminder interval, the departure-board screen). The
estimate is about **16.5 engineer-days, roughly 3.5 weeks**
([`03-roadmap.md`](03-roadmap.md#estimate-and-scope)). If the sync milestone
overruns, the fallback in [ADR-0008](adr/0008-offline-sync-protocol.md#fallback)
(child and plan edits online-only) is the first thing to give.

### Explicit non-goals (MVP)

- **No store publication.** No TestFlight, no Google Play: the user decided not
  to buy the Apple Developer Program or open a Play Console account now. The
  pipeline is store-ready; *Ship to TestFlight* is an optional last milestone.
- **No remote push on iOS** (impossible without the paid Apple programme). iOS
  uses local notifications only; Android gets remote push.
- **No iOS build.** Without Xcode and a paid Apple account there is no
  simulator or device build; iOS runs only in Expo Go on the author's iPhone
  (author's decision, 2026-12-08: *«Только Expo Go»*). In Expo Go the local
  database is not encrypted (demo camps only), Face ID is unavailable and
  background tasks are not relied on. Android gets everything.
- **No AI** in any flow ([ADR-0011](adr/0011-ai-integration.md)).
- No organiser web, no CSV roster import, no PDF generation (the report is a
  print-friendly page), no multi-camp organisations, no phone-to-phone sync
  without internet, no e-mail / password accounts, no account recovery code,
  no document-scanner edge detection (plain camera capture), no English UI
  (the code is i18n-ready; English strings are *later*).
- **Not a medical device.** No dose calculation, no diagnosis, no drug
  interaction checks, no integration with HealthKit or health insurers.

## 6. Success metrics

| Metric | Target | How measured |
|---|---|---|
| Time from notification tap to a recorded dose | ≤ 3 s p50 | Stopwatch in a scripted test with 3 people |
| Time to log a tick with a body-map pin | ≤ 10 s p50 | Same |
| Entries lost or duplicated by sync | 0 in 1,000 randomized offline runs | Property-based sync test (fast-check, two simulated devices) |
| Round notifications fired during a 48 h airplane-mode soak | 100 % | Android device (APK) + iPhone in Expo Go, log of fired vs scheduled |
| Cold start to interactive *Today*, mid-range Android, release build | ≤ 2.5 s | `adb shell am start -W` TotalTime, median of 10 |
| Parent form LCP on Lighthouse mobile (slow 4G) | ≤ 2.0 s | Lighthouse CI |
| API p95 (warm database) | ≤ 300 ms | k6 against preview |
| Reviewer reaches the "wow" moment | ≤ 2 min | The demo script below |

## 7. Two-minute demo script

Filmed for the README; the same steps work for a reviewer with the APK.

| Time | Action | What the viewer sees |
|---|---|---|
| 0:00 | Open the Android app (APK), tap *Vyzkoušet demo* | Seeded camp "Bobří řeka 2026", day 6; *Today* shows the 07:30 round for 3 children; the sync pill says *Synchronizováno* |
| 0:12 | Switch on airplane mode | Pill morphs to *Offline*; nothing else changes |
| 0:18 | A local notification fires: "07:30 · Ranní léky: 3 děti" | Tap opens the round |
| 0:25 | Swipe two doses *given*, the third *not here* | Haptic ticks, the ring fills 2/3, a re-reminder chip "za 60 min" appears |
| 0:40 | Open Tomáš, long-press the left knee on the body map, save a tick | Pin drops with a spring; "levé koleno" filled in; *Today* gains "Kontrola klíštěte · den 3" |
| 0:58 | On the iPhone (leader, app in Expo Go, joined by QR), record the inhaler for Anička | Pill shows *1 čeká na odeslání* |
| 1:08 | Airplane mode off on both | Both pills spin and settle; each phone shows the other's entries within seconds |
| 1:20 | Laptop: open the parent link for Tomáš, fill a medicine update, sign | One-handed mobile-web form with a signature pad |
| 1:40 | Android phone buzzes: "Došlé: 1 nové" | Inbox row, unread; swipe *accept* opens the plan editor prefilled |
| 1:55 | End card | "Offline-first · encrypted · fictional data only" |
