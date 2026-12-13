import { describe, expect, it } from 'vitest';
import { ApiError } from '../../src/api/errors';
import { BOOK_DAYS_AHEAD, bookingWeek, bookProblemOf, lastBookableWeek } from '../../src/features/viewings/booking';
import { formatTime } from '../../src/lib/muscat-time';

const conflict = (code: string, details: { field: string; code: string }[] = []) =>
  new ApiError('response', 409, code as never, code, 'req-409', details);

describe('bookingWeek: the availability range of one week', () => {
  it('runs from Sunday 00:00 to the next Sunday 00:00 in Muscat, sent in UTC', () => {
    expect(bookingWeek('2026-12-06')).toEqual({ from: '2026-12-05T20:00:00.000Z', to: '2026-12-12T20:00:00.000Z' });
  });

  it('stays within the API limit of 31 days', () => {
    const { from, to } = bookingWeek('2026-12-06');
    expect(Date.parse(to) - Date.parse(from)).toBeLessThanOrEqual(31 * 24 * 3600 * 1000);
  });

  it('goes no further than the week of today + 60 days (slots are at most 60 days ahead)', () => {
    expect(BOOK_DAYS_AHEAD).toBe(60);
    // Saturday 5 December 2026 + 60 days = Wednesday 3 February 2027, in the week of Sunday 31 January.
    expect(lastBookableWeek('2026-12-05')).toBe('2027-01-31');
  });

  it('labels slot times in Muscat time', () => {
    expect(formatTime('2026-12-07T05:00:00Z', 'en')).toBe('9:00 AM');
  });
});

describe('bookProblemOf: what a refused request says', () => {
  it('SLOT_TAKEN: someone took the time', () => {
    expect(bookProblemOf(conflict('SLOT_TAKEN'))).toBe('slotTaken');
  });
  it('a slot that has started meanwhile is taken too (400 SLOT_IN_PAST)', () => {
    expect(bookProblemOf(new ApiError('response', 400, 'VALIDATION_FAILED', 'x', 'r', [{ field: 'body.slot_id', code: 'SLOT_IN_PAST' }]))).toBe('slotTaken');
  });
  it('ILLEGAL_TRANSITION TOO_MANY_REQUESTS_FOR_LISTING: five active viewings already', () => {
    expect(bookProblemOf(conflict('ILLEGAL_TRANSITION', [{ field: 'property_id', code: 'TOO_MANY_REQUESTS_FOR_LISTING' }]))).toBe('tooMany');
  });
  it('403: a host of the listing cannot book it', () => {
    expect(bookProblemOf(new ApiError('response', 403, 'FORBIDDEN'))).toBe('own');
  });
  it('404: the listing or the slot is gone', () => {
    expect(bookProblemOf(new ApiError('response', 404, 'NOT_FOUND'))).toBe('gone');
  });
  it('no answer or still running: unknown (the same key is sent again)', () => {
    expect(bookProblemOf(new ApiError('network', 0))).toBe('unknown');
    expect(bookProblemOf(new ApiError('timeout', 0))).toBe('unknown');
    expect(bookProblemOf(conflict('IDEMPOTENCY_IN_PROGRESS'))).toBe('unknown');
  });
  it('429 and anything else', () => {
    expect(bookProblemOf(new ApiError('response', 429, 'RATE_LIMITED'))).toBe('rateLimited');
    expect(bookProblemOf(new ApiError('response', 500, 'INTERNAL'))).toBe('failed');
    expect(bookProblemOf(new Error('x'))).toBe('failed');
  });
});
