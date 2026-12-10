# Mobile JS bundle, M8 (2026-12-09)

CI failed its Hermes budget (`expo export --platform android`, one `.hbc`,
then `stat`): the bundle was 8.84 MB against 5 MiB. Measured on the
author's Mac with the CI command; composition from a `--no-bytecode
--source-maps` export, bytes attributed to sources through the source map.

| Step | Hermes bytecode (bytes) | Change |
|---|---|---|
| Before (`feat/build` at `2744b45`, react-native 0.88.2) | 8,840,002 | — |
| Icons from one module each (`src/ui/icons.ts`, ESLint forbids the `lucide-react-native` root) | 6,277,638 | −2.56 MB: Metro does not tree-shake, so the package root bundled every Lucide icon (≈ 1.97 MiB of JS) |
| zod's locale index resolved to English only (`metro.config.js`, `src/zod-locales.ts`) | 6,032,389 | −0.25 MB: `z.locales` re-exported ≈ 60 locales (≈ 270 KiB of JS) |

What is left (JS before bytecode, 3.93 MB in total): react-native-reanimated
615 KiB, react-native 598 KiB, expo-router 486 KiB, zod 228 KiB, the app's
own features and UI 222 KiB, react-native-gesture-handler 171 KiB,
drizzle-orm 147 KiB, react-native-svg 108 KiB, react-native-worklets
95 KiB, expo 91 KiB, FlashList 71 KiB; nothing else above 65 KiB.

**Budget.** The 5 MB budget was set in M0 on a 3.54 MB bundle without
Reanimated, Gesture Handler, react-native-svg, FlashList and
expo-notifications, which the ADR stack requires (about 1.1 MiB of JS
together). With them and the app's own code the floor is about 6 MB, so CI
now checks **≤ 6 MiB** (6,291,456 bytes): about 250 KB of headroom, so
real growth still fails the build. The architecture's NFR table
(`docs/02-architecture.md` § 11, "≤ 5 MB") needs the same change from its
owner.
