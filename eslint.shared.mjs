// Shared ESLint rules for every package (ESLint 10 flat config). Each app's
// eslint.config.mjs extends these; ESLint picks the config nearest to a file.
import js from '@eslint/js';
import { globalIgnores } from 'eslint/config';
import tseslint from 'typescript-eslint';

/** Security bans from the threat model (T-24, T-28). */
const securityRules = {
  'no-restricted-properties': [
    'error',
    { property: '$queryRawUnsafe', message: 'SQL injection risk (T-28): use the $queryRaw tagged template.' },
    {
      property: '$executeRawUnsafe',
      message: 'SQL injection risk (T-28): use the $executeRaw tagged template.',
    },
  ],
  'no-restricted-syntax': [
    'error',
    {
      selector: "JSXAttribute[name.name='dangerouslySetInnerHTML']",
      message: 'XSS risk (T-24): render text with React escaping.',
    },
  ],
  'no-eval': 'error',
  'no-new-func': 'error',
};

export const ignores = globalIgnores([
  '**/node_modules/',
  '**/dist/',
  '**/out/',
  '**/.next/',
  '**/.wrangler/',
  '**/.expo/',
  '**/coverage/',
  'apps/api/src/generated/',
  'apps/api/worker-configuration.d.ts',
  'docs/', // design prototypes and scripts (design-director)
  'packages/tokens/', // tokens.css and its generator (design-director); dist/ is generated
  'prisma/migrations/',
  'db/',
]);

/** TypeScript rules with type information for the files of `tsconfigRootDir`. */
export function typescript(tsconfigRootDir) {
  return [
    js.configs.recommended,
    ...tseslint.configs.recommendedTypeChecked,
    {
      languageOptions: { parserOptions: { projectService: true, tsconfigRootDir } },
      rules: {
        ...securityRules,
        '@typescript-eslint/no-unused-vars': ['error', { argsIgnorePattern: '^_' }],
      },
    },
    {
      files: ['**/*.{ts,tsx,mts,cts}'],
      rules: {
        '@typescript-eslint/no-non-null-assertion': 'error',
        '@typescript-eslint/consistent-type-imports': 'error',
      },
    },
    // Async mocks mirror async APIs without awaiting anything.
    { files: ['**/*.test.{ts,tsx}'], rules: { '@typescript-eslint/require-await': 'off' } },
    { files: ['**/*.{js,mjs,cjs}'], ...tseslint.configs.disableTypeChecked },
  ];
}
