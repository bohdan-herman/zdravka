# Android release (store-ready, APK on GitHub)

## EAS profiles (`apps/mobile/eas.json`)

| Profile | Output | API | Use |
|---|---|---|---|
| `development` | APK with dev client | preview | Daily work on the Android phone |
| `preview` | APK | preview | Testing a release build |
| `apk` | APK (extends `production`) | production | The GitHub Release download |
| `production` | AAB | production | Play Store-ready, not uploaded |

**Version policy:** `version` in `app.config.ts` is the user-visible SemVer,
raised by hand per release; `versionCode` is remote (`appVersionSource:
remote`) and auto-incremented by `production`/`apk` builds.

**Target SDK:** Expo SDK 58 defaults (`targetSdkVersion` 36). Verify on the
built APK: `aapt2 dump badging app.apk | grep targetSdkVersion`.

**App icon and splash:** not yet in the repo — they are design assets
(design-director). Until then the builds use Expo's defaults.

## Keystore backup (once, after the first EAS build)

EAS generates and stores the upload keystore. Keep an offline copy, otherwise
a lost EAS account means no updates under the same package name:

```
cd apps/mobile && eas credentials -p android
# → production → Keystore → Download → store the .jks and the passwords in a password manager
```

## Remote push (FCM V1, once, by the author)

Push reaches only the APK and dev builds: Android Expo Go has no remote push.

1. Firebase console → new project → add an Android app with the package
   `io.github.bohdanherman.zdravka` → download `google-services.json`. Never
   commit it (`.gitignore` covers it).
2. Upload it to EAS as a file environment variable for every build profile:
   `eas env:create --name GOOGLE_SERVICES_JSON --type file --value ./google-services.json --visibility secret --environment production --environment preview --environment development`
   (`app.config.ts` reads it as `android.googleServicesFile`).
3. Firebase → Project settings → Service accounts → generate a private key,
   then `eas credentials -p android` → Google Service Account → FCM V1 →
   upload that JSON. Keep the file in a password manager and delete the copy.
4. Expo account → Access tokens → create a token for push, then type it into
   `pnpm --filter @zdravka/api exec wrangler secret put EXPO_ACCESS_TOKEN --env preview`
   (the same without `--env` for production). `off` disables remote push.

## Release (only with the author's yes)

```
cd apps/mobile && eas build --profile apk -p android
shasum -a 256 zdravka-*.apk     # paste into the GitHub Release notes
gh release create v0.1.0 zdravka-*.apk --notes-file <notes with SHA-256>
```
