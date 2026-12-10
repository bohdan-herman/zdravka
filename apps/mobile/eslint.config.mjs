import { defineConfig, globalIgnores } from 'eslint/config';
import expoConfig from 'eslint-config-expo/flat.js';
import { ignores, typescript } from '../../eslint.shared.mjs';

export default defineConfig([
  ignores,
  globalIgnores(['src/local-db/migrations/', 'expo-env.d.ts']),
  ...expoConfig,
  // After Expo's config so the typescript-eslint parser (with type information) wins.
  ...typescript(import.meta.dirname),
  // eslint-plugin-react cannot detect the React version under ESLint 10.
  { settings: { react: { version: '19.3' } } },
  {
    // Every haptic goes through ui/haptics.ts, which honours *Vibrace* and maps Android (design N-9).
    files: ['src/**/*.{ts,tsx}', 'app/**/*.{ts,tsx}'],
    ignores: ['src/ui/haptics.ts', '**/*.test.{ts,tsx}'],
    rules: {
      'no-restricted-imports': [
        'error',
        { paths: [{ name: 'expo-haptics', message: 'Use haptic() from src/ui/haptics.ts.' }] },
      ],
    },
  },
  {
    // Metro does not tree-shake: the package root bundles every Lucide icon (~2 MB of Hermes bytecode).
    files: ['src/**/*.{ts,tsx}', 'app/**/*.{ts,tsx}'],
    rules: {
      '@typescript-eslint/no-restricted-imports': [
        'error',
        {
          paths: [
            {
              name: 'lucide-react-native',
              message: 'Import icons from src/ui/icons.ts (one module per icon).',
              allowTypeImports: true,
            },
          ],
        },
      ],
    },
  },
  {
    files: ['*.config.js'],
    languageOptions: {
      sourceType: 'commonjs',
      globals: { module: 'writable', require: 'readonly', __dirname: 'readonly' },
    },
    rules: { '@typescript-eslint/no-require-imports': 'off' },
  },
]);
