# ADR-0012: On-device protection — SQLCipher, Keychain/Keystore key, biometric gate, privacy cover, no backups

- Status: **accepted** (2026-12-08) — confirmed by the author at the architecture gate
- Deciders: author (at the architecture gate), idea-architect

## Context

The phone holds two weeks of health records of up to ~50 children and their
documents. Phones get lost at camp. The data must be unreadable without the
device unlock, must not leak through the app switcher, notifications or
backups, and must leave the device when it is no longer needed.

Facts (checked 2026-12-08):

- `expo-sqlite` supports SQLCipher with the config plugin option
  `useSQLCipher: true` on Android and iOS (not in Expo Go, not on web);
  without it `PRAGMA key` silently does nothing, so check `PRAGMA cipher_version`
  ([expo-sqlite](https://docs.expo.dev/versions/latest/sdk/sqlite/)).
- `expo-secure-store` uses the iOS Keychain and Android Keystore-backed
  encryption; `requireAuthentication` makes values unreadable after biometric
  enrolment changes; values over ~2 KB can fail on some iOS versions
  ([SecureStore](https://docs.expo.dev/versions/latest/sdk/securestore/)).
- `expo-local-authentication` provides Face ID / Touch ID / fingerprint with
  passcode fallback; Face ID needs `NSFaceIDUsageDescription`
  ([LocalAuthentication](https://docs.expo.dev/versions/latest/sdk/local-authentication/)).
- Guideline 5.1.3: personal health information must not be stored in iCloud
  ([guidelines](https://developer.apple.com/app-store/review/guidelines/)).
- iOS runs only in Expo Go ([ADR-0001](0001-mobile-framework-expo.md)), where
  SQLCipher and Face ID are not available.

## Decision

1. **Encrypted database.** On first launch the app generates a random 256-bit
   key, stores it in SecureStore with `WHEN_UNLOCKED_THIS_DEVICE_ONLY`
   (no iCloud Keychain sync, not restorable to another device), opens the DB
   with SQLCipher and asserts `PRAGMA cipher_version` before any query; if the
   assertion fails in a build, the app refuses to start (no silent plaintext
   DB). Applies to Android builds.
1a. **Runtime mode detection, no crash.** At start-up the app checks
   `PRAGMA cipher_version` and whether it runs in Expo Go (`isRunningInExpoGo()`
   from `expo` or `Constants.executionEnvironment`; confirmed in M0):
   - encrypted → normal mode;
   - not encrypted **and** in Expo Go (iOS) → **unencrypted demo mode**: a
     persistent *Nešifrovaný demo režim* banner, and only demo camps can be
     created or joined (a client-side guard against accidental real use, not a
     security boundary);
   - not encrypted in a build → refuse to start with an explanation.
2. **Key not bound to biometrics** (`requireAuthentication: false`): binding it
   would make the DB — and any unsynced entries — unreadable after a
   fingerprint is added. The biometric check gates the **UI** instead.
3. **Biometric gate.** On cold start and after 5 minutes in the background:
   `authenticateAsync` with device-passcode fallback. If the device has no
   passcode at all, the app shows a blocking explanation (no health data on an
   unlocked phone). Face ID is not supported in Expo Go; M1 checks on the
   iPhone whether the passcode fallback still works there, otherwise the lock
   is skipped in Expo Go and the demo-mode banner says so.
4. **Privacy cover.** When the app goes to the background, a blurred cover
   replaces the screen so the app switcher snapshot shows nothing. On Android,
   screens with documents set `FLAG_SECURE` (expo-screen-capture) to block
   screenshots and screen recording.
5. **No backups.** Android `allowBackup: false`. On iOS the database file sits in
   the app container; a device backup would contain only ciphertext whose key
   never leaves the device's Keychain (`…THIS_DEVICE_ONLY`).
6. **Documents** are BLOBs inside the encrypted DB, never plain files
   ([ADR-0007](0007-file-storage-r2-through-worker.md)). Temporary images from
   the camera are deleted after they are compressed into the DB.
7. **Notifications** carry no names or health data
   ([ADR-0009](0009-notifications-local-and-push.md)).
8. **Wipe.** A camp's local data is deleted 14 days after `ends_on` if its
   outbox is empty (otherwise the app nags to sync first); immediately on
   `403` (revoked) or `410` (purged); on *Sign out* / *Delete account* the
   whole DB and the key are destroyed.
9. **Logs.** The app never logs entity contents; debug logging is compiled out
   of release builds.

## Consequences

- Positive: a lost phone exposes nothing without the device passcode; a
  reviewer can see each control in the threat model and in code.
- Negative: SQLCipher needs a native build, so iOS in Expo Go runs without
  encryption at rest and without Face ID — accepted only for demo camps with
  fictional data; in Expo Go the plaintext demo DB sits in Expo Go's container
  and may end up in device backups. A real deployment needs an iOS build (the
  optional TestFlight milestone path).
- Negative: if the OS keystore is reset (factory reset, some Android restores),
  unsynced local data is lost. The sync banner and the 14-day wipe rule keep
  that window small.
- Out of scope: rooted / jailbroken devices.


## M0 outcome — spike B (2026-12-08)

**Code: done; devices: pending.** `isRunningInExpoGo()` from `expo` exists in
SDK 58 (confirmed in the package); `Constants.executionEnvironment` cannot
tell Expo Go from a dev build, so it is not used.
`apps/mobile/src/local-db/open-database.ts` opens the database, reads `PRAGMA
cipher_version` and decides the mode with `decideStorageMode`:
SQLCipher → key from SecureStore (`WHEN_UNLOCKED_THIS_DEVICE_ONLY`, no
biometric binding) applied with `PRAGMA key = "x'…'"` before the first read
and verified by reading `sqlite_master`; no SQLCipher in Expo Go → demo mode
with the *Nešifrovaný demo režim* banner; no SQLCipher in a build → the app
refuses to store anything. Drizzle migrations run in both modes. Unit and
component tests cover all three paths. `expo export` bundles both platforms
(Hermes 3.5 MB Android, 3.6 MB iOS), and Metro serves the project to Expo Go
(runtime `exposdk:58.0.0`).

Still to see on real hardware (roadmap M0.6): the Android dev build reports
SQLCipher and opens the encrypted database; Expo Go on the iPhone shows the
demo banner without crashing.

## M1 outcome (2026-12-09, code phase)

- **Gates in the root layout**, before any navigator: the storage gate (A17)
  when a build lacks SQLCipher, the lock screen (A16) drawn over the navigator
  on cold start and after 5 minutes in the background, and a privacy cover
  (blur on iOS, opaque canvas on Android) whenever the app leaves the
  foreground (T-03).
- **No screen lock on the phone:** a build refuses to run and explains how to
  set one; Expo Go runs without the lock (demo data only) and *Tábor →
  Zabezpečení* says so. If Face ID / passcode authentication itself is not
  available inside Expo Go, the same fallback applies.
- **Demo-only guard of the unencrypted mode:** in Expo Go the app creates only
  demo camps (`demo: true`, 7-day expiry) and redeems invites with
  `demoOnly: true`; the server answers `409 not_demo_camp` for a real camp, so
  the guard holds even against a modified client.
- **Wipe:** sign-out and account deletion close the database, delete the file,
  delete the key from SecureStore and delete the session token.
- Device checks of all of this run after M9 (author's decision, 2026-12-08).

## Links

- [Apple Data Protection capability (available to free accounts)](https://developer.apple.com/help/account/reference/supported-capabilities-ios)
