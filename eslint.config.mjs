// @ts-check
import js from '@eslint/js';
import eslintConfigPrettier from 'eslint-config-prettier/flat';
import nextCoreWebVitals from 'eslint-config-next/core-web-vitals';
import globals from 'globals';
import tseslint from 'typescript-eslint';

export default tseslint.config(
  {
    ignores: [
      '**/node_modules/**',
      '**/dist/**',
      '**/build/**',
      '**/.next/**',
      '**/coverage/**',
      '**/.venv/**',
      '**/next-env.d.ts',
      '**/playwright-report/**',
      '**/test-results/**',
      '**/.lighthouseci/**',
      'pnpm-lock.yaml',
    ],
  },
  js.configs.recommended,
  ...tseslint.configs.recommended,
  {
    languageOptions: {
      ecmaVersion: 2023,
      sourceType: 'module',
      globals: { ...globals.node },
    },
    rules: {
      // Allow intentionally unused names when prefixed with "_" (e.g. omitting a key via destructuring).
      '@typescript-eslint/no-unused-vars': [
        'error',
        { argsIgnorePattern: '^_', varsIgnorePattern: '^_', caughtErrorsIgnorePattern: '^_' },
      ],
    },
  },
  // Next.js rules (React, hooks, a11y, Core Web Vitals) for the web app only. The
  // 'next/typescript' entry is skipped: typescript-eslint is already configured above.
  ...nextCoreWebVitals
    .filter((c) => c.name !== 'next/typescript')
    .map(({ languageOptions, ...c }) => {
      // Keep the typescript-eslint parser from above; Next's parser breaks typed TS rules.
      const { parser: _parser, ...rest } = languageOptions ?? {};
      return { ...c, languageOptions: rest, files: ['apps/web/**/*.{js,jsx,mjs,ts,tsx}'] };
    }),
  {
    files: ['apps/web/**/*.{js,jsx,mjs,ts,tsx}'],
    settings: { next: { rootDir: 'apps/web' } },
  },
  {
    // CommonJS config files (e.g. lighthouserc.cjs) legitimately use require().
    files: ['**/*.cjs'],
    languageOptions: { sourceType: 'commonjs', globals: { ...globals.node } },
    rules: { '@typescript-eslint/no-require-imports': 'off' },
  },
  {
    // MongoDB init scripts run inside mongosh, which provides these globals.
    files: ['infra/mongo/**/*.js'],
    languageOptions: { sourceType: 'script', globals: { db: 'readonly', print: 'readonly' } },
  },
  eslintConfigPrettier,
);
