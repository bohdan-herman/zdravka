# ADR-0001: Expo (React Native) for the mobile app, not Capacitor

- Status: **accepted** (2026-12-08) — confirmed by the author at the architecture gate
- Deciders: author (at the architecture gate), idea-architect

## Context

The app must be shipped quality: offline-first data, local and push
notifications, and gestures and microinteractions that feel native. The
medic uses the app in a tent with no signal, one-handed, often in a hurry. The
app needs an encrypted local database, scheduled local notifications, biometric
unlock, camera capture and a QR scanner. The author has built with Expo before,
and the web part and the API of this project are React / TypeScript too.

App Store guideline 4.2 rejects apps that are "a repackaged website"; an app
whose UI is a web view carries that risk even when it works offline
([guidelines](https://developer.apple.com/app-store/review/guidelines/#minimum-functionality)).

## Decision drivers

1. Native-feeling gestures and animation (swipe-to-record with haptics, body-map
   long-press, sheet transitions) at 60 fps.
2. First-party, maintained modules for SQLite with encryption, notifications,
   secure storage and biometrics.
3. Android APKs without a Play account, and iOS without Xcode or a paid Apple
   account (Expo Go).
4. One codebase, TypeScript, shared zod contracts with the API and the web.
5. Low review risk under guideline 4.2 if the app is later published.

## Considered options

| Option | Notes |
|---|---|
| **Expo SDK 58** (React Native 0.88, React 19.3, New Architecture always on, expo-router 58) | Native UI components; Reanimated + Gesture Handler for gestures on the UI thread; `expo-sqlite` with a built-in SQLCipher option; `expo-notifications`, `expo-secure-store`, `expo-local-authentication`, `expo-camera`; EAS Build can produce an iOS simulator build with no Apple account ([SDK 58](https://expo.dev/changelog/sdk-58), [versions](https://docs.expo.dev/versions/latest/), [New Architecture](https://docs.expo.dev/guides/new-architecture/), [simulator builds](https://docs.expo.dev/build-reference/simulators/)) |
| Capacitor 9 (current major, released 2026-11-30) | Reuses web UI inside WKWebView / Android WebView. Official local-notification and push plugins; SQLite with SQLCipher and biometrics only through community plugins whose v9 support is unverified ([support policy](https://capacitorjs.com/docs/main/reference/support-policy), [APIs](https://capacitorjs.com/docs/apis), [community SQLite](https://github.com/capacitor-community/sqlite)) |
| Native Swift + Kotlin | Best fidelity, two codebases, out of scope for one engineer in three weeks |
| Flutter | Strong UI, but a second language and no shared TypeScript contracts |

## Decision

**Expo SDK 58.** Android uses development and release builds from EAS
(SQLCipher and other config plugins need them). iOS runs **only in Expo Go**
(see the constraint below). Continuous Native Generation (`expo prebuild`)
stays on; no checked-in `ios/` or `android/` folders.

Libraries (versions pinned at M0 after checking each one's compatibility with
SDK 58): expo-router, react-native-reanimated, react-native-gesture-handler,
expo-haptics, react-native-svg (body map), @shopify/flash-list, expo-sqlite
(`useSQLCipher: true`), drizzle-orm (expo-sqlite driver), expo-secure-store,
expo-local-authentication, expo-notifications, expo-background-task,
expo-camera (QR scan + capture), expo-image-picker, expo-image-manipulator,
expo-crypto, expo-network, expo-localization, zod.

Styling: React Native `StyleSheet` with typed tokens generated from the single
`tokens.css` (see the architecture doc § 4). No CSS-in-JS runtime.

## Constraint: iOS runs only in Expo Go (added 2026-12-08)

The author decided not to use Xcode or a paid Apple account: *«насчет xcode -
в аппсторе мы тестить не будем, только в expo»*, then *«Только Expo Go»*.
Without Xcode there is no iOS simulator and no `expo run:ios`; without the paid
programme there is no EAS build for an iPhone. iOS therefore runs only in the
App Store's Expo Go on the author's iPhone.

Facts (checked 2026-12-08):

- App Store Expo Go is at version 58.0.8; version 58.0.5 (22 Oct) "adds support
  for SDK 58", and the store build supports **only one SDK** at a time ("The new
  Expo Go will support only SDK 58") ([App Store listing](https://apps.apple.com/us/app/expo-go/id982107779),
  [SDK 58 changelog](https://expo.dev/changelog/sdk-58)).
- In 2026 Apple approval of store Expo Go stalled for SDKs 55–57, and Expo's
  setup guide currently describes installing Expo Go on an iPhone through
  `eas go` + TestFlight, which needs the paid programme
  ([May 2026 changelog](https://expo.dev/changelog/expo-go-and-app-store-may-2026),
  [setup guide](https://docs.expo.dev/get-started/set-up-your-environment/?platform=ios&device=physical&mode=expo-go)).
- Expo Go opens a project from a development server only when Expo CLI and
  Expo Go are signed in to the same Expo account (setup guide above), and since
  2026-05-12 it loads EAS Update projects only of the signed-in account or its
  organisation ([loading changes](https://expo.dev/changelog/expo-go-loading-changes-may-2026)).
  **A reviewer cannot open this project in their own Expo Go**, neither by QR
  nor by an EAS Update link.
- Expo Go runs only native code included in the Expo SDK
  ([using libraries](https://docs.expo.dev/workflow/using-libraries/));
  SQLCipher is not available in Expo Go ([expo-sqlite](https://docs.expo.dev/versions/latest/sdk/sqlite/));
  Face ID is not supported in Expo Go ([LocalAuthentication](https://docs.expo.dev/versions/latest/sdk/local-authentication/));
  local notifications work in Expo Go ([notifications](https://docs.expo.dev/versions/latest/sdk/notifications/)).

Consequences:

- The mobile JS must stay **Expo Go-compatible**: only Expo SDK modules marked
  "Included in Expo Go" (all libraries listed above are), no custom native
  modules, no third-party native libraries. Config plugins are allowed only for
  build-time settings of the Android build (`useSQLCipher`, `allowBackup`); the
  code detects their absence at runtime ([ADR-0012](0012-on-device-data-protection.md)).
  CI checks the dependency list.
- **SDK pinned to App Store Expo Go** (58 today). The project upgrades only when
  store Expo Go moves to a new SDK — and then must upgrade within weeks,
  because the store build drops the old SDK.
- On iOS: no encryption at rest, no Face ID, no remote push, background tasks
  not relied on ([ADR-0009](0009-notifications-local-and-push.md),
  [ADR-0012](0012-on-device-data-protection.md)). Android keeps everything.
- iOS is shown as a screen recording from the author's iPhone
  ([ADR-0010](0010-build-and-release-store-ready.md)).
- Moving iOS to a real build later (paid account, EAS cloud build, no Xcode
  needed) restores every feature without code changes beyond configuration.

## Consequences

- Positive: gestures and animation run natively; one TypeScript codebase across
  app, API and web; free APK builds; no web-view review risk.
- Positive: the same domain package (schedules, follow-ups) runs on device and
  server.
- Negative: native modules force dev builds, so every native change costs an
  EAS or local build (Free: 15 per platform per month).
- Negative: SDK upgrades are frequent (four in 2026). The project pins SDK 58
  and upgrades only between milestones.
- Neutral: Expo web is **not** used for a demo (SQLCipher, notifications,
  biometrics and camera are unavailable on web). The web demo is the Next.js
  parent pages ([ADR-0002](0002-hosting-one-worker-static-next-and-hono.md)).

## Fallback

If a third-party module breaks on SDK 58 (most likely the document scanner,
which is why the MVP uses plain camera capture), drop it. If Expo tooling
blocks a native need, `expo prebuild` output can be edited with a local config
plugin; abandoning Expo is not expected.


## M0 notes (2026-12-08)

Pinned to the versions of Expo SDK 58's `bundledNativeModules.json` (expo
58.1.1, React Native 0.88.1, React 19.3.0); `expo-doctor` and `expo install
--check` pass. `pnpm check:expo-go` (scripts/check-expo-go.ts) fails CI when a
native dependency is not in the allow-list of modules checked against React
Native Directory's `expoGo` flag. Fonts (Atkinson Hyperlegible Next) are not
loaded yet; the M0 diagnostics screen uses the system font.

## M1 notes (2026-12-09)

- The Expo Go allowlist in `scripts/expo-go.ts` now holds every native module
  M1–M7 use, each checked against React Native Directory (`expoGo: true`) and
  SDK 58's `bundledNativeModules.json`, plus `expo-symbols` for native tab
  icons.
- **One exception:** `expo-background-task` is not part of Expo Go. ADR-0009
  already limits the background reminder window to the Android build, so it is
  listed separately as build-only (`BUILD_ONLY_MODULES`); the app reaches it
  through one module that checks `isRunningInExpoGo()` before a lazy
  `require`, so Expo Go never loads it. The CI check still fails for any other
  native module outside Expo Go.

## Links

- [Expo SDK 58 changelog](https://expo.dev/changelog/sdk-58)
- [Expo `expo-sqlite` (SQLCipher)](https://docs.expo.dev/versions/latest/sdk/sqlite/)
- [Development builds](https://docs.expo.dev/develop/development-builds/introduction/)
- [Capacitor support policy](https://capacitorjs.com/docs/main/reference/support-policy)
- [App Review Guidelines](https://developer.apple.com/app-store/review/guidelines/)
