# Data declarations (answers, not submitted)

## App Store privacy label ("Data Used to Track You": none)

| Data type | Collected | Linked to user | Purpose |
|---|---|---|---|
| Health & Fitness → Health | Yes (children's records entered by staff) | Yes (to the camp) | App functionality |
| Contact Info → Name | Yes (staff display name, parent name) | Yes | App functionality |
| Contact Info → Phone Number | Yes (parent phone, entered by the parent) | Yes | App functionality |
| User Content → Photos | Yes (document photos) | Yes | App functionality |
| Identifiers → Device ID | Yes (device id for sync) | Yes | App functionality |
| Diagnostics, Location, Usage Data, Financial, Browsing | No | — | — |

Tracking: no. Third-party SDKs that collect data: none (no analytics, no ads,
no crash reporter).

## Google Play Data safety

- Data collected: Health info; Personal info (name, phone number); Photos;
  Device or other IDs. Purpose: app functionality. Not shared with third
  parties (processors: Cloudflare, Neon — hosting only).
- Encrypted in transit: yes (HTTPS only). Data deletion: users can request
  deletion (*Smazat účet*); camp data is deleted automatically after 6 months.
- Optional vs required: all required for the feature that uses it.

## Google Play Health apps declaration

- Category: *Medical / health records management* for an organisation's staff
  (camp medic). Not a medical device: the app records, never diagnoses,
  calculates doses or recommends treatment (README and landing say so).
- No Health Connect access. No sensitive permissions beyond camera,
  notifications and exact alarms (`SCHEDULE_EXACT_ALARM`, user-granted;
  `USE_EXACT_ALARM` is blocked in `app.config.ts`).

## iOS privacy manifest audit (`ios.privacyManifests`)

The app runs on iOS only in Expo Go (ADR-0001), which ships its own manifest.
For a future standalone build: the app's JS uses no required-reason API
directly; the Expo SDK 58 modules it uses (`expo-file-system`, `expo-sqlite`,
`expo-secure-store`, `expo-constants`, `expo-device`) ship their own
`PrivacyInfo.xcprivacy`. Before an iOS build, run `npx expo prebuild -p ios`
and check the merged manifest; add `ios.privacyManifests` in `app.config.ts`
only if the merge reports a missing reason.
