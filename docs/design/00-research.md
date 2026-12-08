# Zdravka — design research

> Stage: DESIGN · Date: 2026-12-08 · Author: design-director.
> Every link below was fetched and returned HTTP 200 on 2026-12-08 (checked
> with a script; dead links were replaced). Later documents cite these IDs next
> to the decisions they support: `[S12]` for a source, `[P3]` for a product.

## How the research was done

1. Read the brief, architecture, roadmap and ADRs first; listed the design
   questions they leave open (navigation per platform, swipe semantics, the
   body map, offline states, the parent form, the typeface).
2. Read the primary source for each question: platform guidelines, W3C,
   design-system documentation and practitioners writing on their own sites.
   SEO listicles, AI-written posts and Dribbble shots were not used.
3. Verified the technical facts the design depends on against the tools
   themselves, not against articles: the Expo Go flag of every native module
   in the React Native Directory API, the `expo-haptics` API, the Expo Router
   native-tabs reference for SDK 58, the Google Fonts CSS API and Next.js
   `font-data.json` for the typeface, and a headless render of Czech
   diacritics and tabular figures in that typeface.
4. Studied nine products in the same or adjacent problem space for their
   reasoning, not their layouts.

## Sources

### Platforms and systems

| ID | Source | Principle taken | Applied in |
|---|---|---|---|
| S1 | Apple, *Human Interface Guidelines — Accessibility* · https://developer.apple.com/design/human-interface-guidelines/accessibility | Minimum 44×44 pt targets; support Dynamic Type, Increase Contrast, Reduce Motion, VoiceOver | Target sizes (48 pt here), text scaling to 200 %, `[data-contrast="more"]`, reduced motion (02 § 2, § 6, § 7) |
| S2 | Apple, *HIG — Playing haptics* · https://developer.apple.com/design/human-interface-guidelines/playing-haptics | Use haptics consistently, as a complement to visual feedback, and sparingly; prefer the system feedback types | Haptics vocabulary (05 § 4) |
| S3 | Apple, *HIG — Tab bars* · https://developer.apple.com/design/human-interface-guidelines/tab-bars | Tabs are for navigation, not actions; keep the bar visible; badges only for critical counts | Four tabs; *Zapsat* is a button, not a tab; badge rule (03 § Navigation) |
| S4 | Apple, *HIG — Sheets* · https://developer.apple.com/design/human-interface-guidelines/sheets | Sheets for scoped tasks; detents; Cancel on the leading side | Entry composer, resolve-double-dose sheet on iOS (03 § Sheet) |
| S5 | Apple, *HIG — Typography* · https://developer.apple.com/design/human-interface-guidelines/typography | Body 17 pt as the default reading size; scale with Dynamic Type | Type scale anchored at 17 (02 § 2) |
| S6 | Apple, *HIG — Dark Mode* · https://developer.apple.com/design/human-interface-guidelines/dark-mode | Dark Mode is designed, not inverted; elevated surfaces get lighter | Separate dark ramps; raised surfaces step up (02 § 1, § 5) |
| S7 | Apple, *HIG — Materials* · https://developer.apple.com/design/human-interface-guidelines/materials | Liquid Glass is a functional layer for navigation and controls above content, not for content | Glass only where the system draws it (tab bar, nav bar); content surfaces opaque (01 § Colour, 05 § 2) |
| S8 | Google, *Material 3 — Navigation bar* · https://m3.material.io/components/navigation-bar/overview | 3–5 top-level destinations, active indicator behind the icon, labels always shown | Android navigation bar (03 § Navigation) |
| S9 | Google, *Material 3 — Floating action button* · https://m3.material.io/components/floating-action-button/overview | One FAB for the screen's primary action; extended FAB collapses on scroll | *Zapsat* FAB on Android (03 § FAB) |
| S10 | Google, *Material 3 — Easing and duration tokens* · https://m3.material.io/styles/motion/easing-and-duration/tokens-specs | Named easing curves (standard, emphasized decelerate/accelerate) and a duration scale | Motion tokens (02 § 7) |
| S11 | Google, *Android Accessibility Help — Touch target size* · https://support.google.com/accessibility/android/answer/7101858 | Targets at least 48×48 dp, 8 dp apart | `--zd-size-target-min: 48px` on both platforms (02 § 3) |
| S12 | Android Developers, *Haptics design principles* · https://developer.android.com/develop/ui/views/haptics/haptics-principles | Clear over buzzy; use predefined constants; strength follows importance; be consistent; no haptics beats buzzy haptics | Android half of the haptics map uses `performAndroidHapticsAsync` constants (05 § 4) |
| S13 | Android Developers, *Predictive back* · https://developer.android.com/guide/navigation/custom-back/predictive-back-gesture | Let the system preview back; intercept only for unsaved work | Back behaviour of dialogs and sheets (05 § 3) |
| S14 | Vercel, *Web Interface Guidelines* · https://vercel.com/design/guidelines | Inputs ≥ 16 px (no iOS zoom), never block paste, tabular numbers, honour reduced motion, `touch-action` for gesture areas | Parent web form, signature pad (03 § Web) |

### Accessibility

| ID | Source | Principle taken | Applied in |
|---|---|---|---|
| S15 | W3C, *WCAG 2.2 Quick Reference* · https://www.w3.org/WAI/WCAG22/quickref/ | AA baseline: 1.4.3 contrast, 1.4.11 non-text contrast, 1.4.1 not by colour alone, 2.4.7/2.4.11 focus | Contrast script, status = icon + word + colour (02 § 1) |
| S16 | W3C, *Understanding SC 2.5.7 Dragging Movements* · https://www.w3.org/WAI/WCAG22/Understanding/dragging-movements.html | Anything done by dragging must also work with a single pointer without dragging; a swipe is not an alternative | Tap on a dose row opens a sheet with all actions; body map has *Vybrat ze seznamu* (03 § Dose row, § Body map) |
| S17 | W3C, *Understanding SC 2.5.8 Target Size (Minimum)* · https://www.w3.org/WAI/WCAG22/Understanding/target-size-minimum.html | 24×24 CSS px is the floor | Nothing interactive below 24 px even on the dense states board; app targets 48 |
| S18 | W3C, *Understanding SC 2.3.3 Animation from Interactions* · https://www.w3.org/WAI/WCAG22/Understanding/animation-from-interactions.html | Motion triggered by interaction can be turned off | Reduced-motion variants of every animation (02 § 7) |
| S19 | W3C, *ARIA Authoring Practices — Dialog (Modal)* · https://www.w3.org/WAI/ARIA/apg/patterns/dialog-modal/ | Focus moves into the dialog, is trapped, returns on close; Escape closes | Web dialogs: report birth-date gate, landing menu (03 § Dialog) |
| S20 | Heydon Pickering, *Inclusive Components — Notifications* · https://inclusive-components.design/notifications/ | Status messages go to a polite live region; do not steal focus; label the type in words | Toasts, sync announcements, autosave status (03 § Toast) |
| S21 | Software Mansion, *Reanimated — Accessibility* · https://docs.swmansion.com/react-native-reanimated/docs/guides/accessibility/ | `ReduceMotion.System` makes animations jump to their end; layout animations skip | Native reduced-motion implementation (02 § 7) |
| S22 | Meta, *React Native — Accessibility* · https://reactnative.dev/docs/accessibility | `accessibilityActions`, roles, labels, `accessibilityLiveRegion` | VoiceOver/TalkBack actions for swipes (03 § Dose row) |

### Colour

| ID | Source | Principle taken | Applied in |
|---|---|---|---|
| S23 | Evil Martians, *OKLCH in CSS: why we moved from RGB and HSL* · https://evilmartians.com/chronicles/oklch-in-css-why-quit-rgb-hsl | OKLCH lightness is perceptual, so contrast is predictable and palettes can be generated by formula | All colours authored in OKLCH (02 § 1) |
| S24 | WorkOS, *Radix Colors — Understanding the scale* · https://www.radix-ui.com/colors/docs/palette-composition/understanding-the-scale | 12 steps with fixed jobs: 1–2 backgrounds, 3–5 components, 6–8 borders, 9–10 solids, 11–12 text | Ramp structure and role mapping (02 § 1) |
| S25 | Stripe, *Designing accessible color systems* · https://stripe.com/blog/accessible-color-systems | Perceptually uniform levels make contrast a property of the distance between steps | Same step = same contrast across hues; checked by script (contrast.md) |
| S26 | Linear, *How we redesigned the Linear UI* · https://linear.app/now/how-we-redesigned-the-linear-ui | Themes from a few variables including a contrast variable; reduce visual noise | `[data-contrast="more"]` remap; restraint in chrome (02 § 1) |

### Typography and layout

| ID | Source | Principle taken | Applied in |
|---|---|---|---|
| S27 | Braille Institute, *Atkinson Hyperlegible* · https://www.brailleinstitute.org/freefont/ | Letterforms differentiated for low-vision readers (I/l/1, 0/O, open counters); *Next* has 7 weights and 150+ languages | The typeface (01 § Typography) |
| S28 | Google Fonts, *Atkinson Hyperlegible Next* · https://fonts.google.com/specimen/Atkinson+Hyperlegible+Next | Served with a `latin-ext` subset; variable weight 200–800; listed in `next/font` data | Self-hosting via `next/font/google` and `@expo-google-fonts` (02 § 2) |
| S29 | Matthew Butterick, *Practical Typography — Line length* · https://practicaltypography.com/line-length.html | 45–90 characters per line | `--zd-measure: 68ch` on web text |
| S30 | Steve Schoger & Adam Wathan, *Refactoring UI* · https://www.refactoringui.com/ | Hierarchy through weight and colour before size; fewer borders; emphasise by de-emphasising | Rows, round header, critical strip (03) |
| S31 | James Gilyead & Trys Mudford, *Utopia — fluid type calculator* · https://utopia.fyi/type/calculator/ | Fluid `clamp()` between two viewport widths | `--zd-text-hero`, landing only (02 § 2) |
| S32 | Lucide, *Icon design guide* · https://lucide.dev/guide/design/icon-design-guide | 24 px grid, 2 px stroke, round caps, one consistent style | One icon library, one stroke (02 § 8) |
| S33 | Jon Yablonski, *Laws of UX — Fitts's law* · https://lawsofux.com/fittss-law/ | Large, near targets are faster | Primary actions in the thumb zone; full-width swipe rows |
| S34 | Jon Yablonski, *Laws of UX — Doherty threshold* · https://lawsofux.com/doherty-threshold/ | Responses under ~400 ms keep people in flow | Local write → UI in one frame; no spinners on local actions |

### Interaction and motion

| ID | Source | Principle taken | Applied in |
|---|---|---|---|
| S35 | Rauno Freiberg, *Invisible details of interaction design* · https://rauno.me/craft/interaction-design | Commit gestures on release, not mid-swipe; carry momentum; frequent actions want less motion | Swipe commits on release with velocity (03 § Dose row) |
| S36 | Emil Kowalski, *You don't need animations* · https://emilkowal.ski/ui/you-dont-need-animations | Animate only with a purpose; high-frequency actions get none; keep UI motion under 300 ms | Motion budget and "no animation" list (02 § 7) |
| S37 | Josh W. Comeau, *A friendly introduction to spring physics* · https://www.joshwcomeau.com/animation/a-friendly-introduction-to-spring-physics/ | Stiffness and damping as the two knobs; springs are interruptible | Two spring tokens only (02 § 7) |
| S38 | Nielsen Norman Group, *Contextual swipe* · https://www.nngroup.com/articles/contextual-swipe/ | Swipe is invisible; always offer a visible alternative; keep it consistent; protect with undo | Hint line, tap alternative, 5 s undo; why our swipe is not "delete" (01 § Principles) |
| S39 | Nielsen Norman Group, *Bottom sheets* · https://www.nngroup.com/articles/bottom-sheet/ | Sheets for short contextual tasks; do not stack; back closes | Sheet rules (03 § Sheet) |
| S40 | Nielsen Norman Group, *Skeleton screens* · https://www.nngroup.com/articles/skeleton-screens/ | Skeletons for 2–10 s loads that mirror the layout | Skeleton only for the first sync of a camp |
| S41 | Software Mansion, *Gesture Handler — ReanimatedSwipeable* · https://docs.swmansion.com/react-native-gesture-handler/docs/components/reanimated_swipeable/ | UI-thread swipe rows with thresholds and callbacks | Implementation basis for swipe rows (05 § 1) |

### Forms, content and errors

| ID | Source | Principle taken | Applied in |
|---|---|---|---|
| S42 | GOV.UK Design System, *Question pages* · https://design-system.service.gov.uk/patterns/question-pages/ | One thing per page; a back link; "Continue" | Parent questionnaire steps (04 § Parent form) |
| S43 | GOV.UK Design System, *Check answers* · https://design-system.service.gov.uk/patterns/check-answers/ | Let people review and change answers before sending | Step 5 *Kontrola* |
| S44 | GOV.UK Design System, *Date input* · https://design-system.service.gov.uk/components/date-input/ | Memorable dates as three numeric fields, not a picker | Birth-date gate on the report |
| S45 | Baymard Institute, *Inline form validation* · https://baymard.com/blog/inline-form-validation | Validate after the field is left, then live; say how to fix | Field validation timing (03 § Text field) |
| S46 | Nielsen Norman Group, *Error-message guidelines* · https://www.nngroup.com/articles/error-message-guidelines/ | Visible, specific, constructive, polite | Every error string (01 § Voice) |
| S47 | Nielsen Norman Group, *Designing empty states* · https://www.nngroup.com/articles/empty-state-interface-design/ | Say what is happening, teach, offer the next step | Every empty state (03 § Empty state) |
| S48 | GOV.UK Service Manual, *Writing for user interfaces* · https://www.gov.uk/service-manual/design/writing-for-user-interfaces | Plain words, front-load meaning, verbs on buttons | Voice and tone (01 § Voice) |

### Platform constraints verified for this project

| ID | Source | Fact | Applied in |
|---|---|---|---|
| S49 | Expo, *Haptics* · https://docs.expo.dev/versions/latest/sdk/haptics/ | `impactAsync`, `notificationAsync`, `selectionAsync`, Android-only `performAndroidHapticsAsync` with constants such as `Confirm`, `Reject`, `Long_Press`, `Segment_Tick`, `Gesture_Start`, `Gesture_End`, `Toggle_On`; the iOS Taptic Engine is silent in Low Power Mode | Haptics map (05 § 4) |
| S50 | Expo, *Router — Native tabs* (SDK 58 reference lists "Included in Expo Go") · https://docs.expo.dev/router/advanced/native-tabs/ | System tab bar with Liquid Glass on iOS 26; Material bar on Android, max 5 tabs; badges; `BottomAccessory`; `minimizeBehavior` | Navigation (03 § Navigation, 05 § 2) |
| S51 | Expo, *Development builds — FAQ* · https://docs.expo.dev/develop/development-builds/faq/ | Expo Go ships a fixed set of native libraries; no remote push; local notifications work | Expo Go module matrix (05 § 1) |
| S52 | React Native Directory · https://reactnative.directory/ | Per-library Expo Go flag (queried through its API for every module this design needs) | Expo Go module matrix (05 § 1) |
| S53 | Act 258/2000 Sb. · https://www.zakonyprolidi.cz/cs/2000-258 | Declaration content and the day-before rule (§ 9); informing guardians (§ 11) | Declaration copy, departure board, report (04) |
| S54 | Act 126/1992 Sb. on the protection of the Red Cross emblem and name · https://www.zakonyprolidi.cz/cs/1992-126 | Only listed bodies may use the red cross emblem or imitations of it | The mark is a white cross on green (first-aid sign), never a red cross (01 § Colour) |

## Product references

What to learn is the reasoning; nothing is copied one to one.

| ID | Product | Learn | Avoid |
|---|---|---|---|
| P1 | Apple Health — Medications (iPhone) · https://support.apple.com/en-us/105064 | Two outcomes per dose (*Taken*, *Skipped*); a follow-up reminder 30 min after an unlogged dose; as-needed medicines logged separately. Our *Není tu* re-reminder and the PRN entry follow the same logic | Logging sits three levels deep (Browse → Medications → Log); for a medic the round must be on the first screen |
| P2 | Medisafe · https://www.medisafe.com/ | Acting on a reminder (take / skip / snooze) without hunting for the medicine; a caregiver who sees missed doses. Note: the public site now targets pharma partners, the consumer app behaviour is from use | Engagement mechanics, streaks and promotional content in a health tool |
| P3 | CampDoc — electronic health record for camps · https://www.campdoc.com/electronic-health-record/ | Medication pass built around the "five rights" (right child, medicine, dose, route, time); parent forms with signatures; a health log. Every dose row shows child, medicine, dose and time | Web-first, connectivity assumed (a public review asks for offline); dense desktop forms |
| P4 | Things 3 · https://culturedcode.com/things/ | Calm typography, purposeful motion, a floating create button within thumb reach on iOS (*Magic Plus*) | Gestures with no visible alternative |
| P5 | Linear Mobile · https://linear.app/mobile | Inbox triage with "tap to act, swipe to dismiss, snooze"; a composer tuned for speed | Icon-only rows, dense metadata on a phone |
| P6 | Apple Mail (iPhone) swipe actions · https://support.apple.com/guide/iphone/manage-email-messages-iph0b7cb7d2c/ios | Leading and trailing swipes, full swipe executes, partial swipe reveals buttons; the mental model our inbox uses | Destructive full swipes without undo |
| P7 | Transit · https://transitapp.com/ | Large tabular numbers for "how long until"; ordering by urgency; glanceable in motion and outdoors | Colour-only status |
| P8 | Signal · https://www.signal.org/ | A tiny clock on a message that is not sent yet — a quiet, universally understood "queued" signal | Treating "not sent yet" as an error |
| P9 | Docusign eSignature · https://www.docusign.com/products/electronic-signature | Typed name plus drawn signature, consent text next to the action, a clear "clear and redo" | Small signature boxes, signature pads that scroll the page while drawing |

## What the research changed

- **Swipe is the primary action here, not a destructive one** — NN/g [S38]
  advises against that. It stays because a round is a repeated, high-frequency
  task where one gesture per child matters [S33, S35], but it is protected in
  four ways: a hint line until the first three swipes, a tap alternative for
  every swipe [S16], accessibility actions [S22], and a 5 s undo plus
  "latest record wins" correction.
- **Targets are 48 on both platforms**, not 44 on iOS: gloves, cold fingers and
  a moving child [S1, S11].
- **Secondary text is held to 7:1, not 4.5:1**, because the medic reads the
  phone outdoors in sunlight [S15, S25]; no grey-on-grey.
- **The typeface is chosen for character differentiation**, because a dose is
  text (`1 tableta`, `0,5 ml`, `10 mg`) and misreading it is a safety issue [S27].
- **Glass is left to the operating system** [S7]: the app's own surfaces stay
  opaque so the hard-ban "glassmorphism as default" cannot creep in.
- **The red cross is legally protected** [S54]: the mark is the first-aid
  green cross, which also sets the accent hue.
