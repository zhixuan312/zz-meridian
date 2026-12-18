import { defineConfig, globalIgnores } from 'eslint/config';
import nextVitals from 'eslint-config-next/core-web-vitals';
import nextTs from 'eslint-config-next/typescript';

const eslintConfig = defineConfig([
  ...nextVitals,
  ...nextTs,
  globalIgnores(['.next/**', 'out/**', 'build/**', 'next-env.d.ts', 'cli/payload/**', 'cli/dist/**', 'cli/test/fixture*/**']),
  {
    rules: {
      '@typescript-eslint/no-unused-vars': [
        'error',
        {
          argsIgnorePattern: '^_',
          varsIgnorePattern: '^_',
          caughtErrorsIgnorePattern: '^_',
          ignoreRestSiblings: true,
        },
      ],
    },
  },
  {
    // The package reads untyped JSON (tsconfig, package.json, the manifest). Meridian's scripts carry their own
    // exception in the files that need one, so the rule holds wherever a project copies them.
    files: ['cli/**/*.ts'],
    rules: { '@typescript-eslint/no-explicit-any': 'off' },
  },
  {
    // Tests stand fakes in for a model, a transport or a store; casting a fake to the real type is the point of it.
    files: ['tests/**/*.{ts,tsx}'],
    rules: { '@typescript-eslint/no-explicit-any': 'off' },
  },
  {
    // The same source files Meridian ships (`PAYLOAD_EXCLUDE` in cli/scripts/build-payload.ts), under src, app,
    // scripts and tests. Reported in lint (Tier 3), so it never fails a run or a release.
    files: [
      'src/**/*.{ts,tsx,js,jsx,mjs,cjs}',
      'app/**/*.{ts,tsx,js,jsx,mjs,cjs}',
      'scripts/**/*.{ts,tsx,js,jsx,mjs,cjs}',
      'tests/setup.ts',
      'tests/examples/**/*.{ts,tsx,js,jsx,mjs,cjs}',
    ],
    ignores: [
      'app/system/**',
      'src/system/content.ts',
      'src/system/hero.tsx',
      'src/system/markdown.tsx',
      'src/system/page-stage.tsx',
      'src/system/atlas-shell.tsx',
      'src/system/card-stage.tsx',
      'src/system/preview-loaders.ts',
      'src/system/preview-loading.tsx',
      'src/system/strata.tsx',
      'src/system/token-view.tsx',
      'src/system/tokens-data.ts',
      'src/system/registry.ts',
      'src/components/**/preview.tsx',
      'scripts/fixtures/**',
      'scripts/lib/tier2-pair.ts',
      'scripts/check.local.ts',
    ],
    rules: {
      // A project may hold its own files to this ceiling over src, app, scripts and tests; every shipped file stays
      // under it too, because a project with the same limit cannot split a file that an update restores. Blank lines
      // and comments count, as they did in the test this replaces; the number is ESLint's line count.
      'max-lines': ['error', { max: 700, skipBlankLines: false, skipComments: false }],
    },
  },
]);

export default eslintConfig;
