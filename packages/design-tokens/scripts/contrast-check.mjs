// WCAG 2.x contrast check for the text / background pairs used across the clients, in both themes.
// Exits non-zero if a body pair is below 4.5:1 or a large-only pair is below 3.0:1.
// Exempt pairs (disabled controls, WCAG 1.4.3) are reported but never fail.
import { readFileSync } from 'node:fs';

const MIN_RATIO = { body: 4.5, 'large-only': 3.0, exempt: 0 };

const BACKGROUNDS = ['background.primary', 'background.secondary', 'surface.primary', 'surface.elevated', 'surface.tonal', 'surface.selected'];
const SEMANTIC = ['success', 'warning', 'error', 'info'];

// [text, background, class] as token paths under `color`.
// Large-only pairs may be used only for text >= 18.66 px bold or >= 24 px.
// surface.tonal is translucent: it is measured composited over its theme's background.primary.
// Dark text/tertiary is not used on surface.selected (docs/design/brand.md), so that pair is skipped.
const PAIRS = [];
for (const theme of ['light', 'dark']) {
  for (const bg of BACKGROUNDS) {
    PAIRS.push([`${theme}.text.primary`, `${theme}.${bg}`, 'body']);
    PAIRS.push([`${theme}.text.secondary`, `${theme}.${bg}`, 'body']);
    if (!(theme === 'dark' && bg === 'surface.selected')) {
      PAIRS.push([`${theme}.text.tertiary`, `${theme}.${bg}`, 'body']);
    }
    for (const semantic of SEMANTIC) {
      PAIRS.push([`${theme}.${semantic}`, `${theme}.${bg}`, 'body']);
    }
    PAIRS.push([`${theme}.disabled`, `${theme}.${bg}`, 'exempt']);
  }
}
// Labels on the brand (CTA) fill.
PAIRS.push(['light.on-brand', 'light.brand.primary', 'body']);
PAIRS.push(['light.background.secondary', 'light.brand.primary', 'body']);
PAIRS.push(['dark.on-brand', 'dark.brand.primary', 'body']);

const tokens = JSON.parse(readFileSync(new URL('../tokens.json', import.meta.url), 'utf8'));

function rawHexOf(path) {
  const token = path.split('.').reduce((node, key) => node?.[key], tokens.color);
  if (!token?.$value) throw new Error(`Unknown colour token: color.${path}`);
  const ref = token.$value.match(/^\{color\.(.+)\}$/);
  return ref ? rawHexOf(ref[1]) : token.$value;
}

// Opaque #RRGGBB for a token; an #RRGGBBAA token is composited over `base` (a #RRGGBB).
function hexOf(path, base) {
  const raw = rawHexOf(path);
  if (raw.length !== 9) return raw;
  const alpha = parseInt(raw.slice(7), 16) / 255;
  const top = parseInt(raw.slice(1, 7), 16);
  const under = parseInt(base.slice(1), 16);
  const mix = (shift) => Math.round((((top >> shift) & 0xff) * alpha) + (((under >> shift) & 0xff) * (1 - alpha)));
  return `#${[16, 8, 0].map((shift) => mix(shift).toString(16).padStart(2, '0')).join('')}`;
}

function channel(c) {
  const s = c / 255;
  return s <= 0.03928 ? s / 12.92 : ((s + 0.055) / 1.055) ** 2.4;
}

function luminance(hex) {
  const n = parseInt(hex.slice(1), 16);
  return 0.2126 * channel((n >> 16) & 0xff) + 0.7152 * channel((n >> 8) & 0xff) + 0.0722 * channel(n & 0xff);
}

export function contrastRatio(a, b) {
  const [hi, lo] = [luminance(a), luminance(b)].sort((x, y) => y - x);
  return (hi + 0.05) / (lo + 0.05);
}

let failed = 0;
for (const [text, background, cls] of PAIRS) {
  const base = hexOf(`${background.split('.')[0]}.background.primary`);
  const ratio = contrastRatio(hexOf(text, hexOf(background, base)), hexOf(background, base));
  const pass = ratio >= MIN_RATIO[cls];
  const note = cls !== 'body' && ratio < MIN_RATIO.body ? ` (fails body: ${cls === 'exempt' ? 'disabled only' : 'large text only'})` : '';
  if (!pass) failed += 1;
  console.log(`${pass ? 'PASS' : 'FAIL'}  ${text} on ${background}  ${ratio.toFixed(2)}:1  [${cls} >= ${MIN_RATIO[cls]}]${note}`);
}

if (failed > 0) {
  console.error(`${failed} pair(s) below the required contrast ratio.`);
  process.exit(1);
}
console.log(`All ${PAIRS.length} pairs meet their contrast class.`);
