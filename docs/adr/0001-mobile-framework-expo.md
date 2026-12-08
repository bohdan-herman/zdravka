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
3. iOS builds without a paid Apple account (simulator) and Android APKs
   without a Play account.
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

**Expo SDK 58 with development builds** (not Expo Go: SQLCipher and other
config plugins need a dev build). Continuous Native Generation (`expo prebuild`)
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

## Consequences

- Positive: gestures and animation run natively; one TypeScript codebase across
  app, API and web; free simulator and APK builds; no web-view review risk.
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

## Links

- [Expo SDK 58 changelog](https://expo.dev/changelog/sdk-58)
- [Expo `expo-sqlite` (SQLCipher)](https://docs.expo.dev/versions/latest/sdk/sqlite/)
- [Development builds](https://docs.expo.dev/develop/development-builds/introduction/)
- [Capacitor support policy](https://capacitorjs.com/docs/main/reference/support-policy)
- [App Review Guidelines](https://developer.apple.com/app-store/review/guidelines/)
