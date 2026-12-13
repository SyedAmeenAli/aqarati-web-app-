import ar from '../../messages/ar.json';
import en from '../../messages/en.json';
import type { Locale } from './locale';

export type Messages = typeof en;

const MESSAGES: Record<Locale, Messages> = { en, ar };

/** All UI text of one language. Key parity between the files is tested and checked in CI. */
export function messages(locale: Locale): Messages {
  return MESSAGES[locale];
}
