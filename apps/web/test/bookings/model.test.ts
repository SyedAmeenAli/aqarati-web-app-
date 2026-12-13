import { describe, expect, it } from 'vitest';
import { ApiError } from '../../src/api/errors';
import {
  BOOKING_DAYS,
  BOOKING_NOTES_MAX,
  READ_AGAIN,
  bookingBody,
  bookingDayRange,
  bookingOutcome,
  bookingTimeline,
  bookProblemOf,
  canCancelBooking,
  canReviewBooking,
  cancelProblemOf,
  type BookingLike,
} from '../../src/features/bookings/model';

// Book a provider and the booking page (`/<l>/bookings/[id]`), as the app's T292 booking form and booking screen:
// a day from tomorrow in Muscat, the preferred window, notes up to 500 code points; the requester cancels a
// requested or confirmed booking; a booking the system cancelled (the provider was suspended) says so.
const refused = (status: number, code: string, details: string[] = []) =>
  new ApiError('response', status, code as never, code, `req-${status}`, details.map((detail) => ({ field: 'x', code: detail })));

const booking = (state: string, extra: Partial<BookingLike> = {}): BookingLike => ({
  state: state as BookingLike['state'],
  my_role: 'requester',
  cancelled_by: null,
  ...extra,
});

describe('bookingDayRange: the days the form offers', () => {
  it('starts tomorrow in Muscat, whatever the hour', () => {
    // 23:30 in Muscat on 5 December (19:30 UTC): tomorrow is the 6th.
    expect(bookingDayRange(Date.parse('2026-12-05T19:30:00Z')).min).toBe('2026-12-06');
    // 00:30 in Muscat on 6 December (20:30 UTC on the 5th): tomorrow is the 7th.
    expect(bookingDayRange(Date.parse('2026-12-05T20:30:00Z')).min).toBe('2026-12-07');
  });

  it('offers 90 days, as the app', () => {
    expect(BOOKING_DAYS).toBe(90);
    expect(bookingDayRange(Date.parse('2026-12-05T08:00:00Z'))).toEqual({ min: '2026-12-06', max: '2027-03-05' });
  });
});

describe('bookingBody', () => {
  it('sends the trimmed notes, or none when empty', () => {
    const base = { providerId: 'p', category: 'plumber', date: '2026-12-07', window: 'morning' as const };
    expect(bookingBody({ ...base, notes: '  Two AC units  ' })).toEqual({ provider_id: 'p', category: 'plumber', date: '2026-12-07', preferred_window: 'morning', notes: 'Two AC units' });
    expect(bookingBody({ ...base, notes: '   ' })).toEqual({ provider_id: 'p', category: 'plumber', date: '2026-12-07', preferred_window: 'morning' });
  });

  it('keeps the contract limit of 500 code points', () => {
    expect(BOOKING_NOTES_MAX).toBe(500);
  });
});

describe('bookProblemOf: what a refused booking says', () => {
  it('names the field problems', () => {
    expect(bookProblemOf(refused(400, 'VALIDATION_FAILED', ['NOT_IN_FUTURE']))).toBe('notInFuture');
    expect(bookProblemOf(refused(400, 'VALIDATION_FAILED', ['NOT_OFFERED']))).toBe('notOffered');
    expect(bookProblemOf(refused(400, 'VALIDATION_FAILED', ['TOO_LONG']))).toBe('notesTooLong');
    expect(bookProblemOf(refused(400, 'VALIDATION_FAILED'))).toBe('failed');
  });

  it('tells its own company apart from an account that may not book', () => {
    expect(bookProblemOf(refused(403, 'FORBIDDEN', ['SELF_OR_RELATED']))).toBe('self');
    expect(bookProblemOf(refused(403, 'FORBIDDEN'))).toBe('notAllowed');
  });

  it('a provider that is not public any more is gone', () => {
    expect(bookProblemOf(refused(404, 'NOT_FOUND'))).toBe('gone');
  });

  it('no answer, a 5xx or the same request in progress: unknown (the key is kept)', () => {
    expect(bookProblemOf(new ApiError('network', 0))).toBe('unknown');
    expect(bookProblemOf(new ApiError('timeout', 0))).toBe('unknown');
    expect(bookProblemOf(refused(503, 'DEPENDENCY_UNAVAILABLE'))).toBe('unknown');
    expect(bookProblemOf(refused(409, 'IDEMPOTENCY_IN_PROGRESS'))).toBe('unknown');
  });

  it('rate limit and anything else', () => {
    expect(bookProblemOf(refused(429, 'RATE_LIMITED'))).toBe('rateLimited');
    expect(bookProblemOf(new Error('boom'))).toBe('failed');
  });
});

describe('canCancelBooking: the requester while requested or confirmed', () => {
  it('follows the API table', () => {
    expect(canCancelBooking(booking('requested'))).toBe(true);
    expect(canCancelBooking(booking('confirmed'))).toBe(true);
    for (const state of ['declined', 'cancelled', 'completed']) expect(canCancelBooking(booking(state))).toBe(false);
  });

  it('never for the provider side (T328)', () => {
    expect(canCancelBooking(booking('requested', { my_role: 'provider' }))).toBe(false);
  });
});

describe('canReviewBooking: a completed booking of the requester', () => {
  it('only completed and requester', () => {
    expect(canReviewBooking(booking('completed'))).toBe(true);
    expect(canReviewBooking(booking('confirmed'))).toBe(false);
    expect(canReviewBooking(booking('completed', { my_role: 'provider' }))).toBe(false);
  });
});

describe('bookingOutcome: how it stands or ended', () => {
  it('the system cancellation (provider suspended) has its own outcome', () => {
    expect(bookingOutcome(booking('cancelled', { cancelled_by: 'system' }))).toBe('cancelledBySystem');
  });

  it('who cancelled, from the caller side', () => {
    expect(bookingOutcome(booking('cancelled', { cancelled_by: 'requester' }))).toBe('cancelledByYou');
    expect(bookingOutcome(booking('cancelled', { cancelled_by: 'provider' }))).toBe('cancelledByOther');
    expect(bookingOutcome(booking('cancelled', { my_role: 'provider', cancelled_by: 'provider' }))).toBe('cancelledByYou');
  });

  it('the other states', () => {
    expect(bookingOutcome(booking('requested'))).toBe('requested');
    expect(bookingOutcome(booking('confirmed'))).toBe('confirmed');
    expect(bookingOutcome(booking('completed'))).toBe('completed');
    expect(bookingOutcome(booking('declined'))).toBe('declined');
    expect(bookingOutcome(booking('mystery'))).toBe('unknown');
  });
});

describe('bookingTimeline: the steps of the status timeline', () => {
  it('requested: requested now, confirmed and completed to come', () => {
    expect(bookingTimeline(booking('requested'))).toEqual([
      { step: 'requested', status: 'current' },
      { step: 'confirmed', status: 'todo' },
      { step: 'completed', status: 'todo' },
    ]);
  });

  it('completed: every step done, the last one current', () => {
    expect(bookingTimeline(booking('completed'))).toEqual([
      { step: 'requested', status: 'done' },
      { step: 'confirmed', status: 'done' },
      { step: 'completed', status: 'current' },
    ]);
  });

  it('an ended booking ends on its end state', () => {
    expect(bookingTimeline(booking('declined'))).toEqual([
      { step: 'requested', status: 'done' },
      { step: 'declined', status: 'current' },
    ]);
    expect(bookingTimeline(booking('cancelled', { cancelled_by: 'system' }))).toEqual([
      { step: 'requested', status: 'done' },
      { step: 'cancelled', status: 'current' },
    ]);
  });
});

describe('cancelProblemOf: a refused cancel', () => {
  it('ILLEGAL_TRANSITION: it changed, and it is read again', () => {
    expect(cancelProblemOf(refused(409, 'ILLEGAL_TRANSITION'))).toBe('changed');
    expect(READ_AGAIN.has('changed')).toBe(true);
  });

  it('403 (a suspended or inactive account): not allowed, not read again', () => {
    expect(cancelProblemOf(refused(403, 'FORBIDDEN'))).toBe('notAllowed');
    expect(cancelProblemOf(refused(403, 'ACCOUNT_SUSPENDED'))).toBe('notAllowed');
    expect(READ_AGAIN.has('notAllowed')).toBe(false);
  });

  it('a 409 other than ILLEGAL_TRANSITION is not read as a change', () => {
    expect(cancelProblemOf(refused(409, 'CONFLICT'))).toBe('failed');
  });

  it('no answer: read again too (the cancel may have gone through)', () => {
    expect(cancelProblemOf(new ApiError('network', 0))).toBe('network');
    expect(READ_AGAIN.has('network')).toBe(true);
  });

  it('404, rate limit and the rest', () => {
    expect(cancelProblemOf(refused(404, 'NOT_FOUND'))).toBe('gone');
    expect(cancelProblemOf(refused(429, 'RATE_LIMITED'))).toBe('rateLimited');
    expect(cancelProblemOf(refused(500, 'INTERNAL'))).toBe('failed');
    expect(READ_AGAIN.has('failed')).toBe(false);
  });
});
