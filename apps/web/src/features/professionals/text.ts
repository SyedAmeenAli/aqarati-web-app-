import type { Locale } from '../../lib/locale';

export { plainText, withoutContactDetails } from './contact-filter';

const ARABIC_INDIC = '٠١٢٣٤٥٦٧٨٩';

/** Digits in the form of the page language (Arabic-Indic in Arabic). */
export function localDigits(text: string, locale: Locale): string {
  return locale === 'ar' ? text.replace(/[0-9]/g, (digit) => ARABIC_INDIC[Number(digit)]!) : text;
}

const LANGUAGE_TAG: Record<Locale, string> = { en: 'en-OM-u-nu-latn', ar: 'ar-OM-u-nu-arab' };

/** A long date in Muscat time in the page language; an empty string when the value is not a date. */
export function formatDate(value: string, locale: Locale): string {
  const date = new Date(value);
  if (Number.isNaN(date.getTime())) return '';
  return new Intl.DateTimeFormat(LANGUAGE_TAG[locale], { dateStyle: 'long', timeZone: 'Asia/Muscat' }).format(date);
}
