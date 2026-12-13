// Book a provider and the booking page (`/<l>/bookings/[id]`), as the app's T292 booking form and booking screen and
// the contract's table: a day from tomorrow in Muscat (90 days offered), the preferred window, notes up to 500 code
// points; the requester cancels a requested or confirmed booking; the system cancels when the provider is suspended.
// The API decides; the page only offers.
import { ApiError } from '../../api/errors';
import type { components } from '../../api/generated/openapi';
import { addDays, muscatDay, type Day } from '../../lib/muscat-time';

export type Booking = components['schemas']['Booking'];
export type BookingCreate = components['schemas']['BookingCreate'];
export type PreferredWindow = components['schemas']['PreferredWindow'];
export type BookingLike = Pick<Booking, 'state' | 'my_role' | 'cancelled_by'>;

export const BOOKING_DAYS = 90;
export const BOOKING_NOTES_MAX = 500;
export const WINDOWS = ['morning', 'afternoon', 'evening'] as const satisfies readonly PreferredWindow[];
/** Pages of 100 read per side to find one booking (as the app: at most 5). */
export const LOOKUP_PAGES = 5;
export const LOOKUP_PAGE_SIZE = 100;

/** The days the form offers: tomorrow in Muscat to 90 days on, whatever the computer's own zone. */
export function bookingDayRange(now: number): { min: Day; max: Day } {
  const min = addDays(muscatDay(now), 1);
  return { min, max: addDays(min, BOOKING_DAYS - 1) };
}

export function bookingBody(input: { providerId: string; category: string; date: Day; window: PreferredWindow; notes: string }): BookingCreate {
  const notes = input.notes.trim();
  return {
    provider_id: input.providerId,
    category: input.category,
    date: input.date,
    preferred_window: input.window,
    ...(notes ? { notes } : {}),
  };
}

export type BookProblem = 'notInFuture' | 'notOffered' | 'notesTooLong' | 'self' | 'notAllowed' | 'gone' | 'rateLimited' | 'unknown' | 'failed';

/** What a refused booking says. unknown: no answer, a 5xx or the same request in progress; the key is kept. */
export function bookProblemOf(error: unknown): BookProblem {
  if (!(error instanceof ApiError)) return 'failed';
  if (error.kind !== 'response' || error.status >= 500 || error.code === 'IDEMPOTENCY_IN_PROGRESS') return 'unknown';
  const detail = (code: string) => error.details.some((item) => item.code === code);
  if (error.status === 400) {
    if (detail('NOT_IN_FUTURE')) return 'notInFuture';
    if (detail('NOT_OFFERED')) return 'notOffered';
    if (detail('TOO_LONG')) return 'notesTooLong';
    return 'failed';
  }
  if (error.status === 403) return detail('SELF_OR_RELATED') ? 'self' : 'notAllowed';
  if (error.status === 404) return 'gone';
  if (error.status === 429) return 'rateLimited';
  return 'failed';
}

export function canCancelBooking(booking: BookingLike): boolean {
  return booking.my_role === 'requester' && (booking.state === 'requested' || booking.state === 'confirmed');
}

/** A completed booking lets its requester review the provider (the API checks it again). */
export function canReviewBooking(booking: BookingLike): boolean {
  return booking.my_role === 'requester' && booking.state === 'completed';
}

export type BookingOutcome =
  | 'requested'
  | 'confirmed'
  | 'completed'
  | 'declined'
  | 'cancelledBySystem'
  | 'cancelledByYou'
  | 'cancelledByOther'
  | 'unknown';

export function bookingOutcome(booking: BookingLike): BookingOutcome {
  switch (booking.state) {
    case 'requested':
    case 'confirmed':
    case 'completed':
    case 'declined':
      return booking.state;
    case 'cancelled':
      if (booking.cancelled_by === 'system') return 'cancelledBySystem';
      return booking.cancelled_by === booking.my_role ? 'cancelledByYou' : 'cancelledByOther';
    default:
      return 'unknown';
  }
}

export type TimelineStep = 'requested' | 'confirmed' | 'completed' | 'declined' | 'cancelled';
export type StepStatus = 'done' | 'current' | 'todo';

/** The status timeline: the usual path requested → confirmed → completed, or requested → how it ended. */
export function bookingTimeline(booking: BookingLike): { step: TimelineStep; status: StepStatus }[] {
  const path: TimelineStep[] = ['requested', 'confirmed', 'completed'];
  if (booking.state === 'declined' || booking.state === 'cancelled') {
    return [
      { step: 'requested', status: 'done' },
      { step: booking.state, status: 'current' },
    ];
  }
  const at = Math.max(0, path.indexOf(booking.state as TimelineStep));
  return path.map((step, index) => ({ step, status: index < at ? 'done' : index === at ? 'current' : 'todo' }));
}

export type CancelProblem = 'changed' | 'notAllowed' | 'gone' | 'rateLimited' | 'network' | 'failed';

/** The problems after which the item is read again: it changed, or the change may have gone through. */
export const READ_AGAIN: ReadonlySet<CancelProblem> = new Set(['changed', 'network']);

/** A refused PATCH (a booking's or an engagement's cancel): ILLEGAL_TRANSITION means the item changed meanwhile;
 * 403 means this account may not do it now (suspended or not active). */
export function cancelProblemOf(error: unknown): CancelProblem {
  if (!(error instanceof ApiError)) return 'failed';
  if (error.kind !== 'response') return 'network';
  if (error.code === 'ILLEGAL_TRANSITION') return 'changed';
  if (error.status === 403) return 'notAllowed';
  if (error.status === 404) return 'gone';
  if (error.status === 429) return 'rateLimited';
  return 'failed';
}
