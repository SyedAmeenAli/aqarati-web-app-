// Book a viewing on a listing page: one week of free times at a time (GET /properties/{id}/availability, Muscat
// weeks, Sunday to Saturday as the app), from this week to the week of the last bookable day (slots are published
// at most 60 days ahead, decision D66). Times are shown in Asia/Muscat and sent in UTC.
import { ApiError } from '../../api/errors';
import { addDays, muscatInstant, weekStartOf, type Day } from '../../lib/muscat-time';

export const BOOK_DAYS_AHEAD = 60;

/** The availability range of the week starting on a Sunday: Muscat midnight to Muscat midnight, in UTC. */
export function bookingWeek(weekStart: Day): { from: string; to: string } {
  return { from: muscatInstant(weekStart, 0).toISOString(), to: muscatInstant(addDays(weekStart, 7), 0).toISOString() };
}

/** The Sunday of the last week that can hold a bookable time. */
export function lastBookableWeek(today: Day): Day {
  return weekStartOf(addDays(today, BOOK_DAYS_AHEAD));
}

export type BookProblem = 'slotTaken' | 'tooMany' | 'own' | 'gone' | 'rateLimited' | 'unknown' | 'failed';

/** What a refused request says. slotTaken reads the week again; unknown keeps the key for the retry. */
export function bookProblemOf(error: unknown): BookProblem {
  if (!(error instanceof ApiError)) return 'failed';
  if (error.kind !== 'response' || error.code === 'IDEMPOTENCY_IN_PROGRESS') return 'unknown';
  const detail = (code: string) => error.details.some((item) => item.code === code);
  if (error.code === 'SLOT_TAKEN' || (error.code === 'VALIDATION_FAILED' && detail('SLOT_IN_PAST'))) return 'slotTaken';
  if (error.code === 'ILLEGAL_TRANSITION' && detail('TOO_MANY_REQUESTS_FOR_LISTING')) return 'tooMany';
  if (error.status === 403) return 'own';
  if (error.status === 404) return 'gone';
  if (error.status === 429) return 'rateLimited';
  return 'failed';
}
