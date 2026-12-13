// Copies the shared design-system build into this app before dev and build (npm predev / prebuild):
// tokens.css (CSS variables, generated in packages/design-tokens), the self-hosted fonts, the brand mark and the
// maintenance category icons (the mobile app's, from assets/icons/aq).
// The copies are git-ignored; packages/design-tokens stays the only source.
import { copyFileSync, mkdirSync, readdirSync } from 'node:fs';
import { dirname, join } from 'node:path';
import { fileURLToPath } from 'node:url';

const app = join(dirname(fileURLToPath(import.meta.url)), '..');
const tokens = join(app, '..', '..', 'packages', 'design-tokens');

const copy = (from, to) => {
  mkdirSync(dirname(to), { recursive: true });
  copyFileSync(from, to);
};

copy(join(tokens, 'css', 'tokens.css'), join(app, 'tokens', 'tokens.css'));
copy(join(tokens, 'assets', 'brand', 'aqarati-mark.svg'), join(app, 'public', 'brand', 'aqarati-mark.svg'));
// The icons of the maintenance categories (src/features/maintenance/categories.ts, CATEGORY_ICONS).
const icons = ['wrench', 'sunrise', 'sun', 'interior', 'construction'];
for (const icon of icons) copy(join(tokens, 'assets', 'icons', 'aq', `${icon}.svg`), join(app, 'public', 'brand', 'icons', `${icon}.svg`));
const fonts = readdirSync(join(tokens, 'fonts')).filter((name) => name.endsWith('.ttf'));
for (const font of fonts) copy(join(tokens, 'fonts', font), join(app, 'public', 'fonts', font));
console.log(`tokens: tokens.css, brand mark, ${icons.length} icons and ${fonts.length} fonts copied from packages/design-tokens`);
