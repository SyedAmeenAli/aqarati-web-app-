import { describe, expect, it } from 'vitest';
import { ApiError } from '../../src/api/errors';
import {
  addProblemOf,
  checkSlots,
  MAX_SLOTS,
  maxInRowFor,
  planSlots,
  removeProblemOf,
  SLOT_LENGTHS,
  type SlotPlan,
} from '../../src/features/workspace/listings/availability';

// The same rules as the app's availability_rules.dart (decision D66): 15 to 180 minutes, at most 60 per call,
// in the future and at most 60 days ahead, no overlap. Times are chosen in Asia/Muscat and sent in UTC.
const NOW = Date.parse('2026-12-05T08:00:00Z');
const plan = (overrides: Partial<SlotPlan> = {}): SlotPlan => ({
  day: '2026-12-07',
  startMinutes: 9 * 60,
  length: 30,
  inRow: 1,
  repeat: false,
  weekdays: [],
  weeks: 1,
  ...overrides,
});

describe('planSlots: what Add times sends', () => {
  it('one slot at 9:00 Muscat is 05:00 UTC', () => {
    expect(planSlots(plan())).toEqual([{ starts_at: '2026-12-07T05:00:00.000Z', ends_at: '2026-12-07T05:30:00.000Z' }]);
  });

  it('times in a row are back to back', () => {
    expect(planSlots(plan({ inRow: 3 })).map((slot) => slot.starts_at)).toEqual([
      '2026-12-07T05:00:00.000Z',
      '2026-12-07T05:30:00.000Z',
      '2026-12-07T06:00:00.000Z',
    ]);
  });

  it('a weekly repeat covers the chosen weekdays for the chosen weeks from the day', () => {
    // 7 December 2026 is a Monday (1); Wednesday is 3.
    const slots = planSlots(plan({ repeat: true, weekdays: [1, 3], weeks: 2 }));
    expect(slots.map((slot) => slot.starts_at.slice(0, 10))).toEqual(['2026-12-07', '2026-12-09', '2026-12-14', '2026-12-16']);
  });

  it('a repeat with no weekday makes no slot', () => {
    expect(planSlots(plan({ repeat: true, weekdays: [] }))).toEqual([]);
  });

  it('lengths and the most in a row before midnight', () => {
    expect(SLOT_LENGTHS).toEqual([15, 30, 45, 60, 90, 120, 180]);
    expect(maxInRowFor(9 * 60, 30)).toBe(12);
    expect(maxInRowFor(23 * 60, 30)).toBe(2);
    expect(maxInRowFor(23 * 60 + 50, 30)).toBe(1);
  });
});

describe('checkSlots: problems found before anything is sent', () => {
  it('fine', () => {
    expect(checkSlots(planSlots(plan()), NOW)).toBeNull();
  });

  it('empty, too many, overlapping each other, in the past, too far ahead', () => {
    expect(checkSlots([], NOW)).toBe('empty');
    const many = Array.from({ length: MAX_SLOTS + 1 }, (_, i) => planSlots(plan({ day: '2026-12-07', startMinutes: i * 15, length: 15 }))[0]!);
    expect(checkSlots(many, NOW)).toBe('tooMany');
    expect(checkSlots([...planSlots(plan()), ...planSlots(plan({ startMinutes: 9 * 60 + 15 }))], NOW)).toBe('selfOverlap');
    expect(checkSlots(planSlots(plan({ day: '2026-12-05', startMinutes: 11 * 60 })), NOW)).toBe('inPast');
    expect(checkSlots(planSlots(plan({ day: '2027-02-10' })), NOW)).toBe('tooFar');
  });

  it('back to back is not an overlap', () => {
    expect(checkSlots(planSlots(plan({ inRow: 2 })), NOW)).toBeNull();
  });
});

describe('what the API answered, in the app words', () => {
  const detail = (code: string) => new ApiError('response', 400, 'VALIDATION_FAILED', 'x', 'req', [{ field: 'body.slots.0', code }]);
  it('adding', () => {
    expect(addProblemOf(new ApiError('response', 409, 'SLOT_OVERLAP'))).toBe('overlap');
    expect(addProblemOf(new ApiError('response', 409, 'ILLEGAL_TRANSITION'))).toBe('notLive');
    expect(addProblemOf(detail('SLOT_IN_PAST'))).toBe('inPast');
    expect(addProblemOf(detail('SLOT_TOO_FAR_AHEAD'))).toBe('tooFar');
    expect(addProblemOf(detail('SLOT_DURATION'))).toBe('invalid');
    expect(addProblemOf(new ApiError('response', 429, 'RATE_LIMITED'))).toBe('rateLimited');
    expect(addProblemOf(new ApiError('network', 0))).toBe('unknown');
    expect(addProblemOf(new ApiError('response', 409, 'IDEMPOTENCY_IN_PROGRESS'))).toBe('unknown');
    expect(addProblemOf(new ApiError('response', 500, 'INTERNAL'))).toBe('failed');
  });

  it('removing', () => {
    expect(removeProblemOf(new ApiError('response', 409, 'SLOT_TAKEN'))).toBe('hadViewing');
    expect(removeProblemOf(new ApiError('response', 404, 'NOT_FOUND'))).toBe('gone');
    expect(removeProblemOf(new ApiError('network', 0))).toBe('failed');
  });
});
