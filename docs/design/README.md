# Zdravka — design

Design direction, system, components and screens for the Zdravka app (Expo,
iOS + Android) and its web pages (parent form, report, landing). All people,
children and health data shown here are fictional.

## Reading order

| File | What it answers |
|---|---|
| [`00-research.md`](00-research.md) | Sources `[S1–S54]` and product references `[P1–P9]` behind every decision |
| [`01-direction.md`](01-direction.md) | Personality, five testable principles, typeface, colour concept, motion, voice and tone with Czech copy |
| [`02-design-system.md`](02-design-system.md) | Colour roles and contrast table, type scale, space, radius, elevation, motion, icons, native theme, Tailwind 4 |
| [`03-components.md`](03-components.md) | Every component with anatomy, variants, states, gestures, keyboard, accessibility, platform variant |
| [`04-screens.md`](04-screens.md) | Every screen: purpose, hierarchy, layouts per width, all states, microinteractions, copy, edge content |
| [`05-native-platforms.md`](05-native-platforms.md) | Expo Go module matrix, iOS vs Android adaptation, haptics vocabulary, Expo Go vs APK differences, app icon and splash (§ 6, files in [`assets/app-icon/`](assets/app-icon/)) |
| [`contrast.md`](contrast.md) | Generated WCAG contrast report for light, dark and "more contrast" |
| [`reviews/`](reviews/) | Design reviews of built milestones: issues with severity, screenshots and fixes ([M0](reviews/2026-12-08-m0.md), [M1–M7](reviews/2026-12-09-m1-m7.md)) |

Tokens: [`../../packages/tokens/src/styles/tokens.css`](../../packages/tokens/src/styles/tokens.css)
(single source) → Tailwind 4 `@theme` for the web and, via
[`../../packages/tokens/scripts/build-native.ts`](../../packages/tokens/scripts/build-native.ts),
the typed React Native theme `packages/tokens/dist/native.ts`.

## Decisions approved by the author (2026-12-08)

| # | Decision | Where |
|---|---|---|
| 1 | Typeface: Atkinson Hyperlegible Next everywhere (not Inter, not system fonts) | 01 § Typography, 02 § 2 |
| 2 | One accent: first-aid green; success (*given*) shares the hue | 01 § Colour concept, 02 § 1 |
| 3 | Landing: a short English block now (`lang="en"`): what it is and how to try it (APK, parent-form web demo, iPhone video) | 04 § B4 |
| 4 | Legal and medical texts (declaration statements, tick advice in the report) kept as written and marked as demo content with the demo notice: *Ukázková data · nejde o právní ani zdravotní radu*; README line in English: *Demo data · not legal or medical advice.* (the engineer adds it to the README in M8) | 03 § Demo notice, 04 § B2, B3 |
| 5 | Declaration: the typed name + ticked statements are an accessible alternative to the drawn signature (*Nemůžu se podepsat prstem*); demo signatures have no legal force | 03 § Signature pad, 04 § B2 |
| 6 | *Došlé* tab badge: unread count, except on the day before and on departure day, when it shows children without a valid declaration | 04 § A11 |
| 7 | Formal *vy* everywhere; no gendered verb forms about people; names only in the nominative | 01 § Voice and tone |

## Screenshots to look at first

| Screen | iOS 393 × 852 | Android 412 × 915 |
|---|---|---|
| Dnes (medic's day, mid-swipe) | `screenshots/today-ios-light.png` · `-dark` | `screenshots/today-android-light.png` · `-dark` |
| Dnes after a swipe (undo toast) | `screenshots/today-undo-ios-light.png` · `-dark` | |
| Karta dítěte | `screenshots/child-ios-light.png` · `-dark` | `screenshots/child-android-light.png` · `-dark` |
| Klíště na mapě těla | `screenshots/tick-ios-light.png` · `-dark` | `screenshots/tick-android-light.png` · `-dark` |
| Došlé | `screenshots/inbox-ios-light.png` · `-dark` | `screenshots/inbox-android-light.png` · `-dark` |
| Tabule odjezdu | `screenshots/departure-ios-light.png` · `-dark` | `screenshots/departure-android-light.png` · `-dark` |

| Web page | 375 × 812 | 1440 × 900 |
|---|---|---|
| Parent questionnaire | `screenshots/parent-form-375-light.png` · `-dark` · `parent-form-error-375-light.png` | |
| Declaration + signature | `screenshots/declaration-375-light.png` · `-dark` · `declaration-375-full-light.png` · `declaration-typed-375-light.png` (name + statements) | |
| Report | `screenshots/report-375-light.png` · `-dark` | `screenshots/report-1440-light.png` |
| Landing | `screenshots/landing-375-light.png` · `-dark` | `screenshots/landing-1440-light.png` · `-dark` · `landing-1440-full-light.png` |
| Component states | | `screenshots/states-1440-light.png` · `-dark` |

Also: `today-empty-ios-light.png` (first-run empty), `today-ios-more-contrast-light.png`.

## Commands

```bash
node docs/design/scripts/contrast.mjs --write          # WCAG check → contrast.md (exit 1 on failure)
node packages/tokens/scripts/build-native.ts           # tokens.css → packages/tokens/dist/native.ts
node packages/tokens/scripts/build-native.ts --check   # CI: fails if the native theme is stale
node docs/design/scripts/render.mjs [filter]           # prototypes → screenshots (needs playwright-core)
```

The prototypes are static HTML that load the real `tokens.css`; open them over
any static server from the repository root (for example
`python3 -m http.server` and `http://localhost:8000/docs/design/prototypes/today.html?platform=android&theme=dark`).
Query parameters: `platform=ios|android`, `theme=light|dark`,
`state=default|undo|empty|error|typed`, `contrast=more`, `full=1` (sticky
footers in flow for full-page captures).

## Handoff checklist

- [x] Every token and rule traces to a principle (01) or a cited source (00).
- [x] Contrast verified by script for light, dark and both "more contrast" variants (48 pairs × 4, 0 failures).
- [x] Every screen has every state at three widths (04; "—" marks states that cannot occur, with the reason).
- [x] Touch targets 48 × 48 on both platforms; nothing below 24 × 24 CSS px on the web.
- [x] Visible `:focus-visible` style; reduced-motion variant for every animation (02 § 7).
- [x] Real Czech copy everywhere; diacritics and tabular figures verified in Atkinson Hyperlegible Next by a headless render.
- [x] No hard-ban pattern in the prototypes (checked on the screenshots: no gradients, no glass on our surfaces, no emoji icons, no card soup, no fake metrics, no placeholder names).
- [x] Final screenshots in `screenshots/`.
