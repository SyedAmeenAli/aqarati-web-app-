// CSS output check (npm test): brand-site variable names, light values in :root, dark overrides.
import { test } from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';

const css = readFileSync(new URL('../css/tokens.css', import.meta.url), 'utf8');
const blocks = Object.fromEntries(
  [...css.replace(/\/\*[\s\S]*?\*\//g, '').matchAll(/([^{}]+)\{([^}]*)\}/g)].map(([, selector, body]) => [
    selector.trim(),
    body,
  ]),
);
const root = blocks[':root'] ?? '';
const dark = blocks[":root[data-theme='dark']"] ?? '';

test('spacing, radius and easing use the brand-site names', () => {
  assert.match(root, /--space-1: 4px;/);
  assert.match(root, /--space-11: 80px;/);
  assert.match(root, /--space-xs: 4px;/);
  assert.match(root, /--radius-none: 0px;/);
  assert.match(root, /--radius-md: 18px;/);
  assert.match(root, /--radius-hero: 28px;/);
  assert.match(root, /--ease-standard: cubic-bezier\(0\.33, 1, 0\.68, 1\);/);
  assert.match(root, /--ease-emphasized: cubic-bezier\(0\.2, 0, 0, 1\);/);
  assert.match(root, /--motion-fast: 180ms;/);
  assert.match(root, /--motion-reveal: 640ms;/);
});

test('v3 colours, mobile type scale, layout, controls, icons and press', () => {
  assert.match(root, /--color-light-background-primary: #ede1d4;/i);
  assert.match(root, /--color-dark-brand-primary: #b98a64;/i);
  assert.match(root, /--color-light-surface-tonal: rgba\(251, 247, 241, 0\.72\);/);
  assert.match(root, /--color-light-on-brand: #ffffff;/i);
  assert.match(root, /--type-app-display-small-size: 32px;/);
  assert.match(root, /--type-app-display-small-height: 1\.12;/);
  assert.match(root, /--type-app-label-small-tracking: 1\.4px;/);
  assert.match(root, /--layout-max-content: 520px;/);
  assert.match(root, /--control-button: 56px;/);
  assert.match(root, /--icon-medium: 22px;/);
  assert.match(root, /--press-button: 0\.985;/);
});

test('light elevation and glass live in :root', () => {
  assert.match(root, /--elev-0: none;/);
  assert.match(root, /--elev-1: 0 1px 6px 0 rgb\(45 40 35 \/ 0\.06\);/);
  assert.match(root, /--glass-tint: 247 239 228;/);
  assert.match(root, /--glass-alpha: 0\.7;/);
  assert.match(root, /--glass-blur: 18px;/);
});

test('dark elevation and glass override the same names', () => {
  assert.match(dark, /--elev-1: 0 2px 8px 0 rgb\(0 0 0 \/ 0\.24\);/);
  assert.match(dark, /--elev-3: 0 12px 32px 0 rgb\(0 0 0 \/ 0\.36\);/);
  assert.match(dark, /--glass-tint: 42 35 29;/);
  assert.match(dark, /--glass-alpha: 0\.67;/);
  assert.doesNotMatch(dark, /--space-|--color-/);
});

test('no theme name leaks into elevation or glass variables', () => {
  assert.doesNotMatch(css, /--(elevation|elev)-(light|dark)|--glass-(light|dark)/);
});
