import css from '@eslint/css';
import nextVitals from 'eslint-config-next/core-web-vitals';
import nextTypescript from 'eslint-config-next/typescript';

const code = ['**/*.{js,mjs,cjs,jsx,ts,tsx}'];
const tokenRule = { message: 'Browser storage is not for tokens or personal data (ADR-037): use the Firebase SDK persistence.' };

const config = [
  {
    ignores: ['.next/**', 'node_modules/**', 'src/api/generated/**', 'tokens/tokens.css', 'public/**', 'next-env.d.ts', 'playwright-report/**', 'test-results/**'],
  },
  ...[...nextVitals, ...nextTypescript].map((entry) => ({ ...entry, files: entry.files ?? code })),
  {
    files: code,
    rules: {
      // Text only: React escapes it. Raw HTML would bypass that and the CSP.
      'react/no-danger': 'error',
      // Inline style attributes are blocked by the nonce CSP and skip the logical-properties rule.
      'react/forbid-dom-props': ['error', { forbid: ['style'] }],
      'no-restricted-globals': ['error', { name: 'localStorage', ...tokenRule }],
      'no-restricted-properties': [
        'error',
        { object: 'window', property: 'localStorage', ...tokenRule },
        { object: 'globalThis', property: 'localStorage', ...tokenRule },
        { object: 'self', property: 'localStorage', ...tokenRule },
      ],
    },
  },
  {
    // The end-to-end tests read browser storage only to prove that no token is in it.
    files: ['e2e/**/*.ts'],
    rules: { 'no-restricted-globals': 'off' },
  },
  {
    // Right-to-left from day one: margin-inline-start, inset-inline-end, text-align: start, never left / right.
    files: ['**/*.css'],
    plugins: { css },
    language: 'css/css',
    rules: { 'css/prefer-logical-properties': 'error' },
  },
];

export default config;
