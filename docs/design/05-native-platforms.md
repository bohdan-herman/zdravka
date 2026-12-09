# Zdravka — native platforms, Expo Go and haptics

> How the design is built on iOS and Android with the modules that ship inside
> **Expo Go** (author's decision: iOS runs only in Expo Go; Android gets the
> full build as an APK). Sources: [S49–S52], [S1–S13] in
> [`00-research.md`](00-research.md).

## 1. Module matrix

Checked on 2026-12-08: the Expo Go flag of every native module in the React
Native Directory API [S52] and the Expo SDK 58 references [S50, S51].
"JS" = pure JavaScript on top of a module that is in Expo Go.

| Need in the design | Module | Expo Go | Notes |
|---|---|---|---|
| Native stack, large titles, swipe-back, predictive back | `expo-router` + `react-native-screens` | ✓ | Headers adopt Liquid Glass on iOS 26 automatically (SDK 58) |
| Tab bar (Liquid Glass on iOS, Material on Android), badges, bottom accessory | `expo-router/native-tabs` | ✓ | Stable in SDK 58; Android ≤ 5 tabs |
| Sheets with detents (iOS form sheet, Android bottom sheet) | `react-native-screens` `presentation: 'formSheet'` | ✓ | JS fallback: `@gorhom/bottom-sheet` (✓) |
| Swipe rows, long press, drag of the pin | `react-native-gesture-handler` (`Pan`, `LongPress`, `ReanimatedSwipeable`) | ✓ | UI-thread gestures [S41] |
| Animation, springs, reduced motion | `react-native-reanimated` 4 | ✓ | `ReduceMotion.System` [S21] |
| Haptics | `expo-haptics` | ✓ | § 4 |
| Body map, progress ring, icons | `react-native-svg` + `lucide-react-native` | ✓ / JS | |
| Long lists (children, timeline) | `@shopify/flash-list` | ✓ | |
| Typeface | `expo-font` + `@expo-google-fonts/atkinson-hyperlegible-next` | ✓ / JS | |
| Local reminders (rounds, re-reminders, tick checks) | `expo-notifications` (local) | ✓ | Remote push is **not** in Expo Go → Android APK only |
| Local database | `expo-sqlite` | ✓ | SQLCipher needs a config plugin → **Android APK only**; iOS (Expo Go) unencrypted, flagged in the UI (§ 5) |
| Keys | `expo-secure-store` | ✓ | |
| App lock (Face ID / fingerprint / passcode) | `expo-local-authentication` | ✓ | In Expo Go, Face ID uses Expo Go's own usage string |
| Privacy cover in the app switcher | `expo-blur` (iOS cover view) · `expo-screen-capture` (Android `FLAG_SECURE`) | ✓ | |
| QR invite scan, document capture | `expo-camera`, `expo-image-manipulator`, `expo-image` | ✓ | |
| Time and date pickers | `@react-native-community/datetimepicker` | ✓ | iOS compact/inline, Android dialog |
| Connectivity for the sync pill | `expo-network` | ✓ | |
| Share sheet for the parent link | React Native `Share` | ✓ | Platform share sheet |
| Call the guardian | `Linking.openURL('tel:…')` | ✓ | |
| SF Symbols in native tabs | `expo-symbols` / Native Tabs `sf` | ✓ | Android uses Material Symbols via `md` |
| Background extension of reminders | `expo-background-task` | ✗ (not flagged) | **Android APK only** (user decision: no background tasks on iOS) |
| Remote push (*Došlé: 1 nové*) | `expo-notifications` + FCM | ✗ | **Android APK only** |

**Not used, and why:** home-screen widgets, Live Activities, AlarmKit, App
Intents, iOS context menus (`zeego`), custom native views — none ship in Expo
Go and none is needed for the MVP. `expo-glass-effect` is not flagged for Expo
Go and would add custom glass surfaces, which the direction forbids anyway.
Marked *later* in the roadmap's sense, not designed.

## 2. Navigation per platform

| Element | iOS (HIG [S3, S4, S7]) | Android (Material 3 [S8, S9, S13]) |
|---|---|---|
| Top-level | Native Tabs: system tab bar, Liquid Glass on iOS 26+, SF Symbols, `minimizeBehavior="never"` (the bar keeps full-size targets for one-handed use) | Native Tabs: Material navigation bar, active indicator `accent-subtle`, `labelVisibilityMode="labeled"` |
| Tabs | Dnes · Děti · Došlé (medic only) · Tábor | same |
| Tab badges | Dnes: open doses of a due round · Došlé: unread, or on departure day the number of children without a valid declaration | same |
| Screen header | Native stack, large title on tab roots, inline title when scrolled; sync pill as the trailing header item | Native stack header as a medium top app bar: actions row + 28 sp title; sync pill as the last action |
| Back | Edge swipe and `‹ Previous title` | System back with predictive animation; `←` in the app bar |
| Primary create (*Zapsat*) | 56 pt round button bottom-trailing above the tab bar (Things' pattern [P4]); not a tab | Extended FAB *Zapsat* bottom-end; collapses to icon on scroll down, expands on scroll up [S9] |
| Short task (dose actions, resolve double dose, follow-up check) | `formSheet` with detents `[0.5, 1]`, grabber | `formSheet` rendered as a modal bottom sheet, drag handle |
| Long form (entry composer, tick, child and plan editors) | `formSheet` large detent; *Zrušit* leading, sticky primary button at the bottom | Full-screen dialog: `×` + title, sticky primary button at the bottom |
| Destructive confirmation | `Alert.alert` (system alert, destructive button style) | `Alert.alert` (Material dialog) |
| Segmented choice | Segmented control (track + raised segment) | Material segmented buttons (outlined, check on selected) |
| Tabs inside a screen (child card) | Segmented control under the header | Secondary tabs with 3 dp indicator |
| Switches | `Switch` (UISwitch), `trackColor.true = accent-solid` | `Switch` (Material), same colours |
| Toast | Our toast, 12 pt above the tab bar | Our toast in Snackbar position, above the navigation bar |
| Search (Děti) | Header search bar (`headerSearchBarOptions`), pull down to reveal | Search field in the top app bar |
| Pull to refresh | `RefreshControl` (runs a sync) | same |
| Bottom accessory | During a due round, Native Tabs `BottomAccessory` on Děti / Došlé / Tábor: *07:30 Ranní léky · 1/3 ›* | Same if the bar supports it on the device; otherwise only the Dnes badge |
| Status bar | Follows theme | Follows theme; edge-to-edge (Android 15+) |

Rule: when a native control exists in Expo Go, use it; draw our own only for
domain components (dose row, ring, body map, sync pill, toast).

## 3. Platform behaviours that differ

- **Back with unsaved input:** iOS — a sheet with changes cannot be
  swiped down (`gestureEnabled: false` when dirty) and *Zrušit* asks
  *Zahodit rozepsaný záznam?*. Android — predictive back shows the preview;
  if dirty, the same confirmation appears and back is consumed [S13].
- **Keyboard:** iOS — `ScrollView automaticallyAdjustKeyboardInsets`; Android —
  edge-to-edge with `KeyboardAvoidingView behavior="height"`; the sticky
  primary button rides above the keyboard on both.
- **Time picker:** iOS compact time picker inline in the row (wheel on tap);
  Android Material time dialog with keyboard entry.
- **Exact alarms (Android 14+):** a primer screen explains why, then opens the
  system *Alarms & reminders* setting; if refused, a persistent amber callout
  stays on *Dnes* (ADR-0009).
- **Notification permission:** both platforms get a primer before the system
  prompt; if denied, an info callout on *Dnes* with *Otevřít nastavení*.
- **App switcher:** iOS shows a blurred cover with the wordmark; Android uses
  `FLAG_SECURE`, so the recents thumbnail is blank and screenshots are blocked
  on document screens.
- **Large text:** iOS Dynamic Type and Android font scale both map to
  `maxFontSizeMultiplier` per role (02 § 2).

## 4. Haptics vocabulary

One meaning per pattern, used everywhere the same event happens [S2, S12].
Strength follows importance; nothing buzzes. iOS uses `expo-haptics`
feedback types; Android uses `performAndroidHapticsAsync` constants, which need
no `VIBRATE` permission and fall back gracefully [S49].

| Event | iOS | Android | Paired visual |
|---|---|---|---|
| Swipe crosses the commit threshold (arms) | `impactAsync(Light)` | `Segment_Tick` | Icon scales 1.0 → 1.12, label goes bold |
| Swipe drops back below the threshold (disarms) | `selectionAsync()` | `Segment_Frequent_Tick` | Icon back to 1.0 |
| Long swipe crosses the second threshold (*Není tu*) | `impactAsync(Medium)` | `Context_Click` | Panel turns from amber to blue, label changes |
| Dose committed: given | `notificationAsync(Success)` | `Confirm` | Row settles, status circle fills, ring advances |
| Dose committed: refused | `notificationAsync(Warning)` | `Reject` | Row settles amber |
| Dose committed: not here | `impactAsync(Soft)` | `Gesture_End` | Row settles, re-reminder chip appears |
| Undo | `selectionAsync()` | `Virtual_Key` | Row returns to open |
| Body-map long press recognised (pin drops) | `impactAsync(Medium)` | `Long_Press` | Pin springs in, region label appears |
| Pin dragged into another region | `selectionAsync()` | `Segment_Frequent_Tick` | Region label updates |
| Entry saved (composer, tick, check, resolve) | `notificationAsync(Success)` | `Confirm` | Sheet closes, toast |
| Save blocked by validation | `notificationAsync(Error)` | `Reject` | Field error, focus moves to it |
| Inbox: accept / flag / no changes | `Success` / `impactAsync(Light)` / `impactAsync(Soft)` | `Confirm` / `Toggle_On` / `Gesture_End` | Row settles, unread dot clears |
| Switch toggled | system | `Toggle_On` / `Toggle_Off` | Native switch |

**Never:** on scroll, on tab change, on sync events, on anything the user did
not just do (a double dose arriving from sync is a red card, not a buzz),
in repeated keyboard actions.

Settings: *Nastavení → Vibrace* (default on). iOS is also silent in Low Power
Mode and when system haptics are off, so every haptic has a visual twin. With
reduced motion, haptics stay — they carry the commit, not the animation.

## 5. What differs between iOS (Expo Go) and the Android APK

| Capability | Android APK | iOS in Expo Go | Design response |
|---|---|---|---|
| Encrypted local DB (SQLCipher) | ✓ | ✗ | The demo notice takes its *Nešifrovaný demo režim* variant (03 § Demo notice) everywhere it appears; *Tábor → Zabezpečení* shows the same text as an info row: *V Expo Go není databáze v telefonu šifrovaná. Ukázka používá jen smyšlená data.* (no "Na iPhonu": Expo Go on Android runs the same mode). A build without SQLCipher never runs: it shows the storage gate (04 § A17). |
| Remote push (*Došlé: 1 nové*) | ✓ | ✗ | Inbox refreshes on foreground and every 15 s; the Došlé empty state says *Na iPhonu se nové položky objeví po otevření aplikace.* |
| Background extension of the 48 h reminder window | ✓ | ✗ | Safety-net notification *Otevřete Zdravku, ať naplánuje další připomínky* (no names; formal *vy* — ADR-0009's draft uses the informal *Otevři*) two hours before the window ends; *Dnes* shows *Připomínky naplánované do so 18. 7. 7:30* in Nastavení. |
| Local reminders, haptics, gestures, camera, Face ID, blur | ✓ | ✓ | Same design |
| App icon, splash, name | Own | Expo Go's | The APK and its video show the real icon; the iPhone video runs inside Expo Go |

## 6. App icon, splash and notification icon

Added in the M1–M7 review (2026-12-09): the APK had no icon, splash image or
notification icon, and nothing in this folder specified them. Source files and
rendered PNGs: [`assets/app-icon/`](assets/app-icon/) (preview:
`assets/app-icon/preview.png`). The engineer copies the PNGs to
`apps/mobile/assets/` and wires them in `app.config.ts`.

**Mark.** A white first-aid cross on first-aid green — the ISO 7010 E003
"first aid" sign the medic already knows from every camp kit, and the same `✚`
as the web wordmark. Equal arms, arm thickness 0.34 of the cross, corners
0.16 of the arm; no gradient, no gloss, no letter, no red (the red cross is a
protected emblem). Colours are tokens: `accent-solid` light `#12773d`, dark
`#4ac777`; canvas `#fcfdfc` / `#0f1310`.

| File | Size | Content | `app.config.ts` |
|---|---|---|---|
| `icon.png` | 1024², opaque RGB | cross 500 on `#12773d`, full bleed (the OS masks the corners) | `icon: './assets/icon.png'` |
| `adaptive-icon-foreground.png` | 1024², transparent | white cross 400 (39 % — inside the 66 % safe zone) | `android.adaptiveIcon.foregroundImage`, `backgroundColor: '#12773d'` |
| `adaptive-icon-monochrome.png` | 1024², transparent | black cross 400 (alpha only; Android 13 themed icons) | `android.adaptiveIcon.monochromeImage` |
| `splash-icon.png` / `splash-icon-dark.png` | 288², transparent | cross 200 in `accent-solid` light / dark | `expo-splash-screen` plugin: `image`, `dark.image`, keep `imageWidth: 160` and the canvas colours already set |
| `notification-icon.png` | 96², transparent | white cross 64 (Android status bar uses alpha only) | `expo-notifications` plugin: `icon`, keep `color: accentSolid` |

The splash shows only the cross (no wordmark, no text): it is up for the
font load only, and text there would be in the system font. In Expo Go
(iPhone) the icon and splash are Expo Go's own (§ 5).
