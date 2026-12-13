import { describe, expect, it } from 'vitest';
import { ApiError } from '../../src/api/errors';
import { isViewingId, READ_AGAIN, viewingActions, viewingProblemOf, type ViewingLike } from '../../src/features/viewings/model';

// The viewing page (`/<l>/viewings/[id]`): what each side is offered now (the API's table, decision D67, with its
// time rules, as the app's viewing_controller.dart), and what a refused change says. The API decides; the page
// only offers.
const NOW = Date.parse('2026-12-05T08:00:00Z');
const viewing = (state: string, role: 'host' | 'requester', startsAt = '2026-12-08T06:00:00Z', endsAt = '2026-12-08T06:30:00Z'): ViewingLike => ({
  state: state as ViewingLike['state'],
  my_role: role,
  slot: { starts_at: startsAt, ends_at: endsAt },
});

describe('viewingActions: what the page offers each side', () => {
  it('host, requested and not started: confirm, decline, cancel', () => {
    expect(viewingActions(viewing('requested', 'host'), NOW)).toEqual(['confirm', 'decline', 'cancel']);
  });
  it('host, requested and started: no confirm', () => {
    expect(viewingActions(viewing('requested', 'host', '2026-12-05T07:00:00Z', '2026-12-05T07:30:00Z'), NOW)).toEqual(['decline', 'cancel']);
  });
  it('host, confirmed and not ended: reschedule, cancel', () => {
    expect(viewingActions(viewing('confirmed', 'host'), NOW)).toEqual(['reschedule', 'cancel']);
  });
  it('host, confirmed and ended: complete first', () => {
    expect(viewingActions(viewing('confirmed', 'host', '2026-12-05T07:00:00Z', '2026-12-05T07:30:00Z'), NOW)).toEqual(['complete', 'reschedule', 'cancel']);
  });
  it('requester, requested or confirmed: cancel only', () => {
    expect(viewingActions(viewing('requested', 'requester'), NOW)).toEqual(['cancel']);
    expect(viewingActions(viewing('confirmed', 'requester'), NOW)).toEqual(['cancel']);
  });
  it('declined, cancelled and completed: nothing, for either side', () => {
    for (const state of ['declined', 'cancelled', 'completed']) {
      expect(viewingActions(viewing(state, 'host'), NOW)).toEqual([]);
      expect(viewingActions(viewing(state, 'requester'), NOW)).toEqual([]);
    }
  });
});

const refused = (status: number, code: string, details: string[] = []) =>
  new ApiError('response', status, code as never, code, 'req-1', details.map((detail) => ({ field: 'body', code: detail })));

describe('viewingProblemOf: a refused change', () => {
  it('ILLEGAL_TRANSITION (a host acting on a cancelled viewing) and VERSION_MISMATCH: changed, read again', () => {
    expect(viewingProblemOf(refused(409, 'ILLEGAL_TRANSITION', ['cancelled:confirm:host']), 'confirm')).toBe('changed');
    expect(viewingProblemOf(refused(409, 'VERSION_MISMATCH'), 'cancel')).toBe('changed');
    expect(READ_AGAIN.has('changed')).toBe(true);
  });
  it('names the time rules and the listing', () => {
    expect(viewingProblemOf(refused(409, 'ILLEGAL_TRANSITION', ['LISTING_UNAVAILABLE']), 'confirm')).toBe('listingUnavailable');
    expect(viewingProblemOf(refused(409, 'ILLEGAL_TRANSITION', ['SLOT_STARTED']), 'confirm')).toBe('slotStarted');
    expect(viewingProblemOf(refused(409, 'ILLEGAL_TRANSITION', ['SLOT_NOT_ENDED']), 'complete')).toBe('slotNotEnded');
  });
  it('reschedule to a slot taken, started or gone: slotTaken', () => {
    expect(viewingProblemOf(refused(409, 'SLOT_TAKEN'), 'reschedule')).toBe('slotTaken');
    expect(viewingProblemOf(refused(400, 'VALIDATION_FAILED', ['SLOT_IN_PAST']), 'reschedule')).toBe('slotTaken');
    expect(viewingProblemOf(refused(404, 'NOT_FOUND'), 'reschedule')).toBe('slotTaken');
  });
  it('404 on another action: the viewing is gone', () => {
    expect(viewingProblemOf(refused(404, 'NOT_FOUND'), 'confirm')).toBe('gone');
  });
  it("403: the other side's action, read again", () => {
    expect(viewingProblemOf(refused(403, 'FORBIDDEN'), 'confirm')).toBe('notAllowed');
    expect(READ_AGAIN.has('notAllowed')).toBe(true);
  });
  it('no answer: nothing is assumed and the viewing is read again', () => {
    expect(viewingProblemOf(new ApiError('network', 0), 'confirm')).toBe('network');
    expect(viewingProblemOf(new ApiError('timeout', 0), 'confirm')).toBe('network');
    // No answer came back: the change may have gone through, so the viewing is read again.
    expect(READ_AGAIN.has('network')).toBe(true);
  });
  it('429 and the rest', () => {
    expect(viewingProblemOf(refused(429, 'RATE_LIMITED'), 'confirm')).toBe('rateLimited');
    expect(viewingProblemOf(refused(500, 'INTERNAL'), 'confirm')).toBe('failed');
  });
});

describe('isViewingId', () => {
  it('accepts a UUID only', () => {
    expect(isViewingId('0192a1b2-c3d4-7e5f-8a6b-000000008201')).toBe(true);
    expect(isViewingId('../me')).toBe(false);
    expect(isViewingId('not-a-uuid')).toBe(false);
  });
});
