# ADR-0010: Build and release — store-ready pipeline, not published (Android APK, iOS simulator build)

- Status: **accepted** (2026-12-08) — confirmed by the author at the architecture gate
- Deciders: author (at the architecture gate), idea-architect

## Context

The author decided on 2026-12-08:

- no Google Play: *"от деплоя мобильного приложения в гугл плей я откажусь"*;
  for Android: *"APK для демо (Recommended)"* — the app is built for Android
  and the README links an APK that a reviewer installs;
- no Apple Developer Program for now: *"apple dev тоже не делаем"*, confirmed
  with *"Готово к магазину (Recommended)"* — native app as an Android APK plus
  an iOS simulator build and a video, a web demo, and a build pipeline ready for
  TestFlight so that buying the account later makes TestFlight one task.

The release target is therefore **store-ready, not published**.

Facts (checked 2026-12-08):

- EAS (now also called "Expo Build") Free: 15 Android + 15 iOS builds per month,
  low-priority queue, 45-minute timeout; EAS Update 1,000 MAU; Submit and
  Workflows included; Starter $19/month
  ([pricing](https://expo.dev/pricing), [plans](https://docs.expo.dev/billing/plans/)).
- iOS **simulator** builds need no Apple Developer account
  ([simulator builds](https://docs.expo.dev/build-reference/simulators/)).
- Installing a dev build on a physical iPhone without the paid programme works
  only as a **local** build (`npx expo run:ios --device`, Xcode personal team);
  free provisioning profiles expire after 7 days, at most 3 devices and 3 apps
  per device, 10 App IDs per 7 days; no push, no Associated Domains
  ([development builds](https://docs.expo.dev/develop/development-builds/introduction/),
  [Apple account types](https://developer.apple.com/help/account/basics/about-your-developer-account),
  [capabilities](https://developer.apple.com/help/account/reference/supported-capabilities-ios)).
- Android: `"buildType": "apk"` or `"distribution": "internal"` produce an
  installable APK and an install URL; EAS generates and stores the keystore;
  it can be downloaded with `eas credentials`
  ([APK](https://docs.expo.dev/build-reference/apk/),
  [internal distribution](https://docs.expo.dev/build/internal-distribution/),
  [app credentials](https://docs.expo.dev/app-signing/app-credentials/)).
- `eas build --local` works on macOS for both platforms (Android needs the SDK
  and a JDK, which this Mac does not have yet)
  ([local builds](https://docs.expo.dev/build-reference/local-builds/)).
- Expo SDK packages ship their own privacy manifests; third-party pods may need
  entries under `ios.privacyManifests` ([Apple privacy](https://docs.expo.dev/guides/apple-privacy/)).
- Google Play now requires target API 36 for new apps and updates (since
  2026-08-31) ([target API](https://support.google.com/googleplay/android-developer/answer/11926878)).
- App Review guideline 5.1.1(ix): apps in highly regulated fields such as
  healthcare should be submitted by a legal entity, not an individual
  ([guidelines](https://developer.apple.com/app-store/review/guidelines/)) — a
  risk for any future App Store submission from a personal account.

## Decision

### Build profiles (`apps/mobile/eas.json`)

| Profile | Platform | Output | Signing | API |
|---|---|---|---|---|
| `development` | Android, iOS simulator | Dev client | EAS keystore / none | local or preview |
| `preview` | Android | APK, internal distribution (install URL) | EAS-managed keystore | preview |
| `apk` | Android | Release APK attached to a **GitHub Release** | EAS-managed keystore | production |
| `simulator` | iOS | `.app` for the iOS Simulator (zipped, attached to the GitHub Release) | none | production |
| `production` | Android AAB, iOS IPA | Store builds; **not built by default**; `autoIncrement` build numbers, `eas submit` config prepared | requires accounts | production |

- Version source: `appVersion` policy with remote build numbers.
- Android `targetSdkVersion` 36, `allowBackup: false`, notification channel
  defined in config.
- The iOS simulator build and a screen recording from it carry the iOS story;
  the author can also run a local dev build on their own iPhone with the free
  personal team (7-day profile).

### Distribution

- **Android:** signed release APK on GitHub Releases (permanent link in the
  README) plus the EAS internal-distribution URL for quick testing. The README
  explains "install unknown apps" and shows the SHA-256 of the APK.
- **iOS:** simulator build on GitHub Releases with `xcrun simctl install`
  instructions, plus the video.
- **Web:** the landing page, parent form and report on Workers
  ([ADR-0002](0002-hosting-one-worker-static-next-and-hono.md)).
- **No Expo web build** of the app (see ADR-0001).
- **EAS Update (OTA)** is not used in the MVP: changes to a health app ship as
  versioned builds.

### Store-ready artefacts (in the repository, `docs/store/`)

- Privacy policy (also served at `/privacy`), support page, data deletion
  instructions.
- App Store privacy "nutrition label" answers (Health: collected, linked to
  the user, not used for tracking), Play Data safety answers, Play Health apps
  declaration answers, export compliance (standard encryption only).
- Review notes: demo mode, fictional data, "not a medical device" statement.
- Store listing texts (Czech, English) and the screenshot list per device size.
- `ios.privacyManifests` entries checked for every third-party pod
  (required-reason APIs).

### CI/CD

- GitHub Actions on every PR: typecheck, lint, unit + component tests
  (jest-expo / Vitest), `expo-doctor`, `expo export` bundle-size check, API
  integration + RLS tests against Postgres in a service container, web build +
  Playwright, gitleaks, `npm audit`; CodeQL as its own workflow.
- Deploy (main → production, PR label → preview): `prisma migrate deploy`
  (owner URL secret) → `wrangler deploy`, after the author adds the secrets.
- Mobile builds are **manual** (`eas build --profile apk|simulator`) at
  milestones to protect the 15-builds quota; an optional `workflow_dispatch`
  job runs them from CI with `EXPO_TOKEN`.
- Keystore backup: the author downloads it with `eas credentials` into their
  password manager (losing it means a new app identity for updates).

### Optional last milestone: Ship to TestFlight

Runs only if the author buys the Apple Developer Program ($99/year): create the
App Store Connect record, `eas build --profile production -p ios`, `eas
submit`, internal testers (no review), then external testers / public link
(first build reviewed). Before external testing, re-check guideline 5.1.1(ix).

## Consequences

- Positive: zero spend; a reviewer with Android installs the real app in a
  minute; the pipeline proves store readiness without publication.
- Negative: no TestFlight link and no store badge in the README; the README
  says plainly that the app is store-ready but not published.
- Negative: iOS reviewers see the simulator build and video only, unless they
  build locally.
- Negative: sideloaded APK updates are manual (no store updates); the app shows
  its version and links to the latest release.

## Links

- [EAS internal distribution](https://docs.expo.dev/build/internal-distribution/)
- [EAS managed credentials](https://docs.expo.dev/app-signing/managed-credentials/)
- [TestFlight overview](https://developer.apple.com/help/app-store-connect/test-a-beta-version/testflight-overview)
- [App privacy details](https://developer.apple.com/app-store/app-privacy-details/)
- [Play Health apps declaration](https://support.google.com/googleplay/android-developer/answer/14738291)
