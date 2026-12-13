import type { Locale } from './locale';

// Muscat time for calendars (viewing times, W6; viewings, W7): the web side of the app's muscat_time.dart.
// Asia/Muscat is UTC+4 all year (Oman has no daylight saving), so a fixed offset is exact, and nothing here depends
// on the computer's own time zone. A calendar day is a Muscat date written YYYY-MM-DD.

/** A Muscat calendar date, YYYY-MM-DD. */
export type Day = string;

const OFFSET_MS = 4 * 60 * 60 * 1000;
const DAY_MS = 24 * 60 * 60 * 1000;
const DAY = /^(\d{4})-(\d{2})-(\d{2})$/;
const TIME_ZONE = 'Asia/Muscat';

/** Midnight UTC of a calendar day: day arithmetic on it never meets a time-zone jump. */
function utcMidnight(day: Day): number {
  const match = DAY.exec(day);
  if (!match) throw new RangeError(`Not a calendar day: ${day}`);
  const [year, month, date] = [Number(match[1]), Number(match[2]), Number(match[3])];
  const time = Date.UTC(year, month - 1, date);
  if (new Date(time).getUTCMonth() !== month - 1 || new Date(time).getUTCDate() !== date) throw new RangeError(`Not a calendar day: ${day}`);
  return time;
}

const dayOf = (utc: number): Day => new Date(utc).toISOString().slice(0, 10);

/** Whether a value is a real calendar day (YYYY-MM-DD). */
export function isDay(value: string): value is Day {
  try {
    utcMidnight(value);
    return true;
  } catch {
    return false;
  }
}

/** The Muscat calendar day of an instant. */
export function muscatDay(instant: number | string | Date): Day {
  return dayOf(new Date(instant).getTime() + OFFSET_MS);
}

/** The instant minutes after Muscat midnight of a calendar day (minutes may run past midnight). */
export function muscatInstant(day: Day, minutes: number): Date {
  return new Date(utcMidnight(day) + minutes * 60_000 - OFFSET_MS);
}

/** Minutes after Muscat midnight of an instant. */
export function muscatMinutes(instant: number | string | Date): number {
  const time = new Date(instant).getTime() + OFFSET_MS;
  return Math.floor((((time % DAY_MS) + DAY_MS) % DAY_MS) / 60_000);
}

/** The calendar day a number of days after a day (before it when negative). */
export function addDays(day: Day, days: number): Day {
  return dayOf(utcMidnight(day) + days * DAY_MS);
}

/** 0 for Sunday to 6 for Saturday. */
export function weekdayOf(day: Day): number {
  return new Date(utcMidnight(day)).getUTCDay();
}

/** The Sunday that starts the week (Sunday to Saturday, as the app) of a calendar day. */
export function weekStartOf(day: Day): Day {
  return addDays(day, -weekdayOf(day));
}

const TAG: Record<Locale, string> = { en: 'en-GB', ar: 'ar-OM-u-nu-arab' };
// en-US for times only: 9:00 AM, as the app (en-GB writes 9:00 am).
const TIME_TAG: Record<Locale, string> = { en: 'en-US', ar: 'ar-OM-u-nu-arab' };
const cache = new Map<string, Intl.DateTimeFormat>();

function format(tag: string, name: string, options: Intl.DateTimeFormatOptions): Intl.DateTimeFormat {
  const key = `${tag}:${name}`;
  let found = cache.get(key);
  if (!found) {
    found = new Intl.DateTimeFormat(tag, { timeZone: TIME_ZONE, ...options });
    cache.set(key, found);
  }
  return found;
}

/** An instant's time in Muscat: 9:00 AM; ٩:٠٠ ص in Arabic. */
export function formatTime(instant: number | string | Date, locale: Locale): string {
  return format(TIME_TAG[locale], 'time', { hour: 'numeric', minute: '2-digit', hour12: true }).format(new Date(instant));
}

/** A calendar day in full: Sunday 6 December (localised weekday, month and digits). */
export function formatDayLabel(day: Day, locale: Locale): string {
  // Midday of the day in Muscat, read in Muscat time.
  return format(TAG[locale], 'day', { weekday: 'long', day: 'numeric', month: 'long' })
    .format(muscatInstant(day, 12 * 60))
    .replace(/,/g, '');
}

/** A short calendar day: 6 Dec, with the year when asked (12 Dec 2026). */
export function formatShortDay(day: Day, locale: Locale, withYear = false): string {
  const options: Intl.DateTimeFormatOptions = locale === 'ar' ? { day: 'numeric', month: 'long' } : { day: 'numeric', month: 'short' };
  return format(TAG[locale], withYear ? 'short-year' : 'short', withYear ? { ...options, year: 'numeric' } : options).format(muscatInstant(day, 12 * 60));
}

/** The short name of a weekday (0 Sunday to 6 Saturday): Sun. */
export function formatWeekday(weekday: number, locale: Locale): string {
  // 6 December 2026 was a Sunday.
  return format(TAG[locale], 'weekday', { weekday: 'short' }).format(muscatInstant(addDays('2026-12-06', weekday), 12 * 60));
}
