import { readFileSync } from 'node:fs';
import { join } from 'node:path';
import type { Locale } from '../../lib/locale';

// The Terms and Privacy texts are the mobile app's files (never edited here). scripts/legal-texts.mjs checks them
// and copies them into legal/ before dev and build, and the pages import those copies, so the text is part of the
// server bundle: a change on mobile shows in the next web build, and the mobile folder never enters the image.
export const LEGAL_KINDS = ['terms', 'privacy'] as const;
export type LegalKind = (typeof LEGAL_KINDS)[number];

export function isLegalKind(value: string): value is LegalKind {
  return (LEGAL_KINDS as readonly string[]).includes(value);
}

/** apps/mobile/assets/legal/<kind>_<language>.md, from the app folder. */
export function legalSourcePath(app: string, kind: LegalKind, locale: Locale): string {
  return join(app, '..', 'mobile', 'assets', 'legal', `${kind}_${locale}.md`);
}

/** The mobile file, read from apps/web (where `next build` and the tests run). */
export function readLegalSource(kind: LegalKind, locale: Locale, app: string = process.cwd()): string {
  return readFileSync(legalSourcePath(app, kind, locale), 'utf8');
}
