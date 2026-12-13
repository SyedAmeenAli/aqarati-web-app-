// Before dev and build (npm predev / prebuild): checks the app's Terms and Privacy texts
// (apps/mobile/assets/legal, the only source) and copies them into legal/ (git-ignored), which the legal pages
// import as text. A file with raw HTML, Markdown the page does not render, or no title stops the build here.
import { copyFileSync, mkdirSync } from 'node:fs';
import { dirname, join } from 'node:path';
import { fileURLToPath } from 'node:url';
import { legalTitle, parseLegalMarkdown } from '../src/features/legal/markdown.ts';
import { LEGAL_KINDS, legalSourcePath, readLegalSource } from '../src/features/legal/source.ts';

const app = join(dirname(fileURLToPath(import.meta.url)), '..');
mkdirSync(join(app, 'legal'), { recursive: true });

for (const kind of LEGAL_KINDS) {
  for (const locale of ['en', 'ar']) {
    const name = `${kind}_${locale}.md`;
    try {
      legalTitle(parseLegalMarkdown(readLegalSource(kind, locale, app)));
    } catch (error) {
      console.error(`legal texts: ${name}: ${error instanceof Error ? error.message : error}`);
      process.exit(1);
    }
    copyFileSync(legalSourcePath(app, kind, locale), join(app, 'legal', name));
  }
}
console.log('legal texts: terms and privacy (en, ar) checked and copied from apps/mobile/assets/legal');
