import { defineConfig, globalIgnores } from 'eslint/config';
import nextVitals from 'eslint-config-next/core-web-vitals';
import { ignores, typescript } from '../../eslint.shared.mjs';

export default defineConfig([
  ignores,
  globalIgnores(['next-env.d.ts']),
  ...nextVitals,
  // After Next's config so the typescript-eslint parser (with type information) wins.
  ...typescript(import.meta.dirname),
  { settings: { next: { rootDir: import.meta.dirname } } },
  {
    files: ['public/**/*.js'],
    languageOptions: { sourceType: 'script', globals: { window: 'readonly', document: 'readonly' } },
  },
]);
