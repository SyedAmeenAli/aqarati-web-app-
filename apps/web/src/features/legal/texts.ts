import 'server-only';
import type { Locale } from '../../lib/locale';
import { legalTitle, parseLegalMarkdown, type LegalBlock } from './markdown';
import type { LegalKind } from './source';
// Copies made by scripts/legal-texts.mjs before dev and build; imported as text (next.config.ts), so they are part
// of the server bundle.
import privacyAr from '../../../legal/privacy_ar.md';
import privacyEn from '../../../legal/privacy_en.md';
import termsAr from '../../../legal/terms_ar.md';
import termsEn from '../../../legal/terms_en.md';

const SOURCES: Record<LegalKind, Record<Locale, string>> = {
  terms: { en: termsEn, ar: termsAr },
  privacy: { en: privacyEn, ar: privacyAr },
};

export interface LegalText {
  title: string;
  blocks: LegalBlock[];
}

const parsed = new Map<string, LegalText>();

/** One legal page's title and blocks, parsed once per process. */
export function legalText(kind: LegalKind, locale: Locale): LegalText {
  const key = `${kind}_${locale}`;
  let text = parsed.get(key);
  if (!text) {
    const blocks = parseLegalMarkdown(SOURCES[kind][locale]);
    text = { title: legalTitle(blocks), blocks };
    parsed.set(key, text);
  }
  return text;
}
