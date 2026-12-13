import type { Locale } from './locale';

// Numbers and money for display (architecture 127.3): en-OM / ar-OM, OMR (whole amounts without decimals, baisa with three), Arabic-Indic digits
// in Arabic. Formatters are built once per language.
const LANGUAGE_TAG: Record<Locale, string> = { en: 'en-OM-u-nu-latn', ar: 'ar-OM-u-nu-arab' };

const money = new Map<Locale, Intl.NumberFormat>();
const moneyWhole = new Map<Locale, Intl.NumberFormat>();
const counts = new Map<Locale, Intl.NumberFormat>();

function moneyFormat(locale: Locale, whole = false): Intl.NumberFormat {
  const cache = whole ? moneyWhole : money;
  let format = cache.get(locale);
  if (!format) {
    const digits = whole ? 0 : 3;
    format = new Intl.NumberFormat(LANGUAGE_TAG[locale], {
      style: 'currency',
      currency: 'OMR',
      currencyDisplay: locale === 'en' ? 'code' : 'symbol',
      minimumFractionDigits: digits,
      maximumFractionDigits: digits,
    });
    cache.set(locale, format);
  }
  return format;
}

const DECIMAL = /^[0-9]{1,15}(\.[0-9]{1,3})?$/;

/**
 * An API Money value (a decimal string such as "185000.000") as a price. The string is formatted as it is, so no
 * floating-point rounding changes it. Anything else shows as an empty string.
 */
export function formatPrice(amount: string, locale: Locale, fixed = false): string {
  if (!DECIMAL.test(amount)) return '';
  // Intl formats a numeric string exactly (ES2023); the cast satisfies older lib typings.
  // A whole amount reads without decimals; an amount with baisa keeps all three decimals. The value is never changed; `fixed` (the loan figures) always shows three decimals.
  const whole = !fixed && (!amount.includes('.') || /^[0-9]+\.0{1,3}$/.test(amount));
  return moneyFormat(locale, whole).format(amount as `${number}`).replace(/ /g, ' ');
}

const clockFormats = new Map<Locale, Intl.DateTimeFormat>();
const dayFormats = new Map<Locale, Intl.DateTimeFormat>();
const muscatDay = new Intl.DateTimeFormat('en-CA', { timeZone: 'Asia/Muscat' });

/** A short time for a conversation list: the clock for today (Muscat), the day and month otherwise. */
export function formatListTime(iso: string, locale: Locale, now: Date = new Date()): string {
  const time = Date.parse(iso);
  if (Number.isNaN(time)) return '';
  const today = muscatDay.format(now) === muscatDay.format(time);
  const cache = today ? clockFormats : dayFormats;
  let format = cache.get(locale);
  if (!format) {
    format = new Intl.DateTimeFormat(
      locale === 'ar' ? 'ar-OM-u-nu-arab' : 'en-GB',
      today ? { hour: '2-digit', minute: '2-digit', hourCycle: 'h23', timeZone: 'Asia/Muscat' } : { day: 'numeric', month: 'short', timeZone: 'Asia/Muscat' },
    );
    cache.set(locale, format);
  }
  return format.format(time);
}

const compact = new Map<Locale, Intl.NumberFormat>();

/** A short price for a map pin ("OMR 315K"), from the same API Money string; empty for anything else. */
export function formatCompactPrice(amount: string, locale: Locale): string {
  if (!DECIMAL.test(amount)) return '';
  let format = compact.get(locale);
  if (!format) {
    format = new Intl.NumberFormat(LANGUAGE_TAG[locale], {
      style: 'currency',
      currency: 'OMR',
      currencyDisplay: locale === 'en' ? 'code' : 'symbol',
      notation: 'compact',
      maximumFractionDigits: 1,
    });
    compact.set(locale, format);
  }
  return format.format(Number(amount)).replace(/ /g, ' ');
}

/** A whole number (bedrooms, square metres) in the digits of the page language. */
export function formatCount(value: number, locale: Locale): string {
  let format = counts.get(locale);
  if (!format) {
    format = new Intl.NumberFormat(LANGUAGE_TAG[locale], { maximumFractionDigits: 0 });
    counts.set(locale, format);
  }
  return format.format(value);
}

const days = new Map<Locale, Intl.DateTimeFormat>();
const times = new Map<Locale, Intl.DateTimeFormat>();

/** A day in Muscat time, such as 3 January 2027 (Arabic-Indic digits in Arabic). */
export function formatDay(iso: string, locale: Locale): string {
  const time = Date.parse(iso);
  if (Number.isNaN(time)) return '';
  let format = days.get(locale);
  if (!format) {
    format = new Intl.DateTimeFormat(locale === 'ar' ? 'ar-OM-u-nu-arab' : 'en-GB', { day: 'numeric', month: 'long', year: 'numeric', timeZone: 'Asia/Muscat' });
    days.set(locale, format);
  }
  return format.format(time);
}

/** A day and time in Muscat time, such as 10 Dec 2026, 10:00. */
export function formatDayTime(iso: string, locale: Locale): string {
  const time = Date.parse(iso);
  if (Number.isNaN(time)) return '';
  let format = times.get(locale);
  if (!format) {
    format = new Intl.DateTimeFormat(locale === 'ar' ? 'ar-OM-u-nu-arab' : 'en-GB', {
      day: 'numeric',
      month: 'short',
      year: 'numeric',
      hour: '2-digit',
      minute: '2-digit',
      hourCycle: 'h23',
      timeZone: 'Asia/Muscat',
    });
    times.set(locale, format);
  }
  return format.format(time);
}
