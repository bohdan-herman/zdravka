// Metro bundles every module it reaches (no tree shaking), and zod's root
// re-exports all its ~60 locales as `z.locales` (≈ 270 KiB of JS, ≈ 0.4 MB of
// Hermes bytecode). The app only uses zod's default English messages, so
// metro.config.js resolves zod's locale index to this module instead.
export { default as en } from 'zod/v4/locales/en.js';
