# ADR-0009: Local notifications for medication rounds; remote push on Android only (Expo Push → FCM)

- Status: **accepted** (2026-12-08) — confirmed by the author at the architecture gate
- Deciders: author (at the architecture gate), idea-architect

## Context

Two kinds of notification matter:

1. **Medication rounds and tick checks** must fire on time in airplane mode with
   the app closed. Only on-device scheduling can do that.
2. **"Something new arrived"** (a parent submission, another device's entries)
   needs remote push and therefore a network.

The author will not buy the Apple Developer Program for now (decision of
2026-12-08). Apple's capability table shows **Push Notifications** as not
available to free accounts; Background Modes are
([supported capabilities](https://developer.apple.com/help/account/reference/supported-capabilities-ios)).
Expo confirms that iOS push credentials need a paid account and that local
notifications work with a free account
([push setup](https://docs.expo.dev/push-notifications/push-notifications-setup/),
[free vs paid](https://expo.dev/blog/apple-developer-program-explained-free-vs-paid)).

Platform facts (checked 2026-12-08):

- iOS keeps only the soonest 64 pending local notifications; Apple states it
  on the deprecated `UILocalNotification` page and the current API inherits
  the behaviour (developers confirm it; the current docs give no number)
  ([UILocalNotification](https://developer.apple.com/documentation/uikit/uilocalnotification)).
- `expo-notifications` local triggers: date, time interval, daily, monthly on
  both platforms ([notifications](https://docs.expo.dev/versions/latest/sdk/notifications/)).
- Android 13+ needs the `POST_NOTIFICATIONS` runtime permission; Android 14
  denies `SCHEDULE_EXACT_ALARM` by default for new installs, and
  `USE_EXACT_ALARM` is for alarm-clock and calendar apps only
  ([notification permission](https://developer.android.com/develop/ui/views/notifications/notification-permission),
  [exact alarms](https://developer.android.com/about/versions/14/changes/schedule-exact-alarms),
  [Play policy](https://support.google.com/googleplay/android-developer/answer/16558241)).
- Expo Push Service: 600 notifications/s per project, 100 messages per request,
  receipts after ~15 min, deleted after 24 h; Android needs FCM V1 credentials
  uploaded to EAS; silent (data-only) delivery is not guaranteed
  ([sending](https://docs.expo.dev/push-notifications/sending-notifications/),
  [FCM credentials](https://docs.expo.dev/push-notifications/fcm-credentials/),
  [what you need to know](https://docs.expo.dev/push-notifications/what-you-need-to-know/)).
- FCM is no-cost on the Firebase Spark plan
  ([Firebase pricing](https://firebase.google.com/pricing)).

## Considered options

- Push provider: **Expo Push Service** (one API for both platforms, receipts,
  works the day APNs credentials exist) vs direct FCM HTTP v1 from the Worker
  (needs OAuth2 service-account JWT signing in the Worker and a second path for
  APNs later) vs OneSignal (another vendor, another SDK).
- Round reminders: **local scheduling with a rolling window** vs server-sent
  push (fails offline — rejected) vs iOS AlarmKit (stretch, not in MVP).

## Decision

### Local notifications (both platforms)

- `packages/domain` expands every active plan into dose slots for the next
  **48 hours** in the camp time zone and groups them into **rounds** (same
  minute → one notification: "07:30 · Ranní léky: 3 děti").
- `apps/mobile/src/notifications/scheduler.ts` diffs the wanted rounds against
  the stored scheduled set and cancels / schedules with deterministic
  identifiers (`round:{campId}:{instant}`), at most **48** round notifications,
  leaving room under 64 for re-reminders and tick checks. A final notification
  two hours before the window ends says "Otevřete Zdravku, ať naplánuje další
  připomínky".
- It runs on: app start, foreground, sync applied, plan changed, dose recorded,
  and — **in the Android build only** — from `expo-background-task`
  (WorkManager, ≥ 15 min). On iOS the app runs in Expo Go
  ([ADR-0001](0001-mobile-framework-expo.md)): the module is listed as
  included in Expo Go, but its behaviour inside Expo Go on iOS is not
  documented and iOS decides when tasks run (default 12 h, short intervals
  ignored, physical device only), so iOS extends the window only on app start
  and foreground ([background task](https://docs.expo.dev/versions/latest/sdk/background-task/)).
- *Not here* → a one-off re-reminder after 60 min (setting: 30/60/120).
- Tick checks (day 3, day 14) → one notification each at 09:00 camp time.
- Reminders are a **per-device setting** (default on for medics, off for
  leaders), so two phones do not both ring unless wanted. When a dose is
  recorded on another device and synced, the round notification is updated or
  cancelled on this one.
- Android: request `POST_NOTIFICATIONS`; explain and request
  `SCHEDULE_EXACT_ALARM` (not `USE_EXACT_ALARM`); if refused, schedule anyway
  (inexact) and show a persistent warning in *Today*. A dedicated high-
  importance channel "Léky".
- Content rule: **no names and no health details** on the lock screen, only
  counts and times.

### Remote push (Android only in the MVP)

- The app registers its Expo push token via `PUT /api/v1/devices/{deviceId}`.
- Types:
  1. `inbox.new` — visible: "Došlé: 1 nové" to the camp's medic devices after a
     parent submission.
  2. `sync.hint` — data-only, to the camp's other devices after a push batch,
     throttled to one per device per 30 s; on receipt the app runs one pull.
- Sent from the Worker with `ctx.waitUntil` (`POST https://exp.host/--/api/v2/push/send`,
  `EXPO_ACCESS_TOKEN` for enhanced security). Tickets with
  `DeviceNotRegistered` clear the token. Receipts are not polled in the MVP.
- Push is **a hint**: correctness never depends on it.

### iOS remote push — known limitation

Without the paid Apple Developer Program the app cannot get the Push
Notifications capability, an APNs key, or a provisioning profile that includes
`aps-environment`. iOS therefore receives **no remote push** in the MVP; it
runs in Expo Go and relies on foreground polling and local notifications (local
notifications are available in Expo Go). Android remote push needs the APK:
Expo Go on Android has no remote push since SDK 53. When the account exists
(optional milestone *Ship to TestFlight*), EAS generates the APNs key and the
same Expo Push code path starts working on iOS without server changes.

## Consequences

- Positive: the safety-critical reminders need no network and no paid account.
- Positive: one server code path for both platforms once APNs exists.
- Negative: iOS shows no "new submission" alert while the app is closed.
- Negative: Android exact delivery depends on a user-granted permission; the
  app makes the state visible instead of hiding it.

## M3 outcome (2026-12-09, code written; verified in M8)

- The window logic is pure TypeScript in `packages/domain/src/rounds/`
  (`expandSlots` on the camp's wall clock with only `Intl`, `slotState`,
  `todayRounds`, `plannedReminders`); `apps/mobile/src/notifications/scheduler.ts`
  only diffs against the OS. Ids are `round:{campId}:{instant}`,
  `again:{campId}:{planId}@{slotAt}` and `safety:{campId}`; at most 48 rounds
  and 10 re-reminders.
- **Undo is a new dose status `undone`** (migration `20261209130000_m3_dose_undone`):
  dose events stay append-only and the latest record wins. An `undone`
  cancels the latest record of **its own phone** for the slot, so the slot
  shows what stood before: open, or another phone's record. *(Changed in M8,
  QA-MOB-2: undo used to re-record the previous outcome as this phone's own
  record, so a mistaken refusal undone over another phone's *given* raised a
  false double-dose alert. The report counts by the same rule.)*
- A possible double dose is two or more **devices** whose latest record for
  the slot is `given`; a re-swipe on the same phone is a correction. A
  `dose_review` entry pointing at one of the records resolves it.
- The background task (`apps/mobile/src/notifications/background.ts`) is
  defined at startup only in the Android build: `expo-background-task` is
  required lazily after the Expo Go check, `expo-task-manager` (part of Expo
  Go) defines it. The body syncs once and reschedules; a failed sync still
  reschedules.
- The pull answer now carries the caller's `userId`, so a device names its own
  records offline (*Tereza · 07:32*) before the server confirms them.

## Links

- [expo-background-task](https://docs.expo.dev/versions/latest/sdk/background-task/)
- [FCM HTTP v1](https://firebase.google.com/docs/cloud-messaging/send/v1-api)
- [About your developer account (free vs programme)](https://developer.apple.com/help/account/basics/about-your-developer-account)
