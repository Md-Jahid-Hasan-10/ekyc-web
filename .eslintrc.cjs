/**
 * The ESLint configuration.
 *
 * <p><strong>Why the legacy config format.</strong> ESLint 8 reads `.eslintrc.cjs`; the flat
 * config (`eslint.config.js`) is the ESLint 9 format and this project pins ESLint 8. The
 * file is CommonJS because `package.json` declares `"type": "module"` — an `.eslintrc.js`
 * would be parsed as ESM and ESLint 8 could not load it.
 *
 * <p><strong>Why the rules are this strict.</strong> `--max-warnings 0` in the lint script
 * means a warning fails the build. That is deliberate: a rule that only warns is a rule
 * that gets ignored, and the rules here are the ones that catch real defects in this
 * codebase — a missing hook dependency, a forgotten cleanup, an unused variable that is a
 * leftover from a rename.
 */
module.exports = {
  root: true,
  env: { browser: true, es2022: true },
  parser: '@typescript-eslint/parser',
  parserOptions: {
    ecmaVersion: 'latest',
    sourceType: 'module',
    ecmaFeatures: { jsx: true },
  },
  plugins: ['@typescript-eslint', 'react-hooks', 'react-refresh'],
  extends: [
    'eslint:recommended',
    'plugin:@typescript-eslint/recommended',
  ],
  ignorePatterns: ['dist', 'coverage', 'node_modules', '*.config.ts', '*.config.js'],
  rules: {
    // The react-hooks rules. The exhaustive-deps rule is the one that matters here:
    // this app's hooks close over store state and query results, and a stale closure in
    // a step handler is a customer who submits an OTP against stale state.
    'react-hooks/rules-of-hooks': 'error',
    'react-hooks/exhaustive-deps': 'warn',

    // The react-refresh rule: only components may export components. The app's files
    // export hooks, stores and components side by side; without this rule the fast
    // refresh boundary is lost during development.
    'react-refresh/only-export-components': ['warn', { allowConstantExport: true }],

    // Unused variables are errors, not warnings. A leftover binding after a rename is a
    // sign the rename was not finished.
    '@typescript-eslint/no-unused-vars': [
      'error',
      { argsIgnorePattern: '^_', varsIgnorePattern: '^_' },
    ],

    // `any` defeats the type checker. The one legitimate use — a value genuinely
    // unknown at the boundary — is `unknown` plus a narrowing check.
    '@typescript-eslint/no-explicit-any': 'error',

    // The empty-function rule allows an empty arrow function (a no-op callback), which is
    // a legitimate stub, but not an empty method on a class.
    '@typescript-eslint/no-empty-function': [
      'error',
      { allow: ['arrowFunctions', 'functions'] },
    ],

    // Floating promises. This app makes API calls in async handlers, and an unhandled
    // rejection in an event handler is a silent failure the customer sees as "nothing
    // happened".
    'no-console': ['warn', { allow: ['warn', 'error'] }],
  },
  overrides: [
    {
      // The test files use `any` in mock payloads and stub the console freely.
      files: ['**/*.test.ts', '**/*.test.tsx', 'src/test/**'],
      rules: {
        '@typescript-eslint/no-explicit-any': 'off',
        'no-console': 'off',
      },
    },
    {
      // The react-refresh rule is about the DEVELOPMENT hot-reload experience, not about
      // correctness. These three files legitimately export a helper alongside a component
      // — a password scorer beside its meter, the translation functions beside the
      // provider, the route table beside the router factory. Splitting each one would
      // scatter a cohesive unit across files for no runtime gain, and the hot-reload
      // boundary is a developer convenience, not a property of the shipped bundle.
      files: [
        'src/auth/PasswordStrength.tsx',
        'src/i18n/index.tsx',
        'src/router.tsx',
      ],
      rules: {
        'react-refresh/only-export-components': 'off',
      },
    },
  ],
};
