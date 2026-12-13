import { QueryClient } from '@tanstack/react-query';
import { describe, expect, it } from 'vitest';
import { ApiError } from '../../src/api/errors';
import { actionProblemOf, findInPages, stateName } from '../../src/features/workspace/business';
import { businessKeys } from '../../src/features/workspace/parts';
import { refreshAfterAction } from '../../src/features/workspace/use-item-action';
import { queryKeys } from '../../src/state/query';
import { amountOmr, BOOKING_FILTERS, bookingActions, bookingFilterFrom } from '../../src/features/workspace/bookings/model';
import { ENGAGEMENT_FILTERS, engagementActions, engagementFilterFrom } from '../../src/features/workspace/engagements/model';

const response = (status: number, code: string) => new ApiError('response', status, code as never, 'API words', 'req-1');

describe('engagement actions follow the side and the state (updateEngagement table)', () => {
  it('the professional confirms or declines a requested engagement', () => {
    expect(engagementActions({ my_role: 'professional', state: 'requested' })).toEqual(['confirm', 'decline']);
  });

  it('the client can only cancel a requested engagement (T324 side)', () => {
    expect(engagementActions({ my_role: 'client', state: 'requested' })).toEqual(['cancel']);
  });

  it('nothing is offered once the engagement left requested, and an unknown state offers nothing', () => {
    for (const state of ['confirmed', 'declined', 'cancelled', 'expired', 'later_state']) {
      expect(engagementActions({ my_role: 'professional', state: state as never })).toEqual([]);
      expect(engagementActions({ my_role: 'client', state: state as never })).toEqual([]);
    }
  });

  it('filters come from a fixed list only', () => {
    expect(ENGAGEMENT_FILTERS).toEqual(['all', 'requested', 'confirmed', 'declined', 'cancelled', 'expired']);
    expect(engagementFilterFrom('confirmed')).toBe('confirmed');
    expect(engagementFilterFrom('<b>')).toBe('all');
    expect(engagementFilterFrom(null)).toBe('all');
  });
});

describe('booking actions follow the side and the state (updateBooking table)', () => {
  it('the provider confirms or declines a request and completes or cancels a confirmed booking', () => {
    expect(bookingActions({ my_role: 'provider', state: 'requested' })).toEqual(['confirm', 'decline']);
    // updateBooking: either party may cancel a confirmed booking.
    expect(bookingActions({ my_role: 'provider', state: 'confirmed' })).toEqual(['complete', 'cancel']);
  });

  it('the requester can cancel while requested or confirmed (T324 side)', () => {
    expect(bookingActions({ my_role: 'requester', state: 'requested' })).toEqual(['cancel']);
    expect(bookingActions({ my_role: 'requester', state: 'confirmed' })).toEqual(['cancel']);
  });

  it('a cancelled, declined or completed booking offers nothing', () => {
    for (const state of ['cancelled', 'declined', 'completed']) {
      expect(bookingActions({ my_role: 'provider', state: state as never })).toEqual([]);
    }
  });

  it('filters come from a fixed list only', () => {
    expect(BOOKING_FILTERS).toEqual(['all', 'requested', 'confirmed', 'completed', 'declined', 'cancelled']);
    expect(bookingFilterFrom('completed')).toBe('completed');
    expect(bookingFilterFrom('drop table')).toBe('all');
  });

  it('the amount paid is optional, at least 0, sent with exactly three decimals', () => {
    expect(amountOmr('')).toEqual({ ok: true, value: null });
    expect(amountOmr(' 12 ')).toEqual({ ok: true, value: '12.000' });
    expect(amountOmr('0')).toEqual({ ok: true, value: '0.000' });
    expect(amountOmr('7.5')).toEqual({ ok: true, value: '7.500' });
    expect(amountOmr('٢٥')).toEqual({ ok: true, value: '25.000' });
    for (const bad of ['-1', '1.2345', 'abc', '1e3', '1234567890']) expect(amountOmr(bad).ok, bad).toBe(false);
  });
});

describe('actionProblemOf: what an engagement or booking action answer means', () => {
  it('ILLEGAL_TRANSITION means the item changed: the page refreshes it', () => {
    expect(actionProblemOf(response(409, 'ILLEGAL_TRANSITION'))).toBe('changed');
  });

  it('names the other answers', () => {
    expect(actionProblemOf(response(403, 'FORBIDDEN'))).toBe('forbidden');
    expect(actionProblemOf(response(404, 'NOT_FOUND'))).toBe('gone');
    expect(actionProblemOf(response(429, 'RATE_LIMITED'))).toBe('rateLimited');
    expect(actionProblemOf(new ApiError('network', 0))).toBe('network');
    expect(actionProblemOf(new ApiError('timeout', 0))).toBe('network');
    expect(actionProblemOf(response(400, 'VALIDATION_FAILED'))).toBe('generic');
    expect(actionProblemOf(new Error('x'))).toBe('generic');
  });
});

describe('findInPages: one item among the caller’s pages (no single GET in the contract)', () => {
  const pages: Record<string, { items: { id: string }[]; next_cursor: string | null }> = {
    start: { items: [{ id: 'a' }, { id: 'b' }], next_cursor: '2' },
    '2': { items: [{ id: 'c' }], next_cursor: null },
  };
  const read = (cursor: string | null) => Promise.resolve(pages[cursor ?? 'start']!);

  it('reads page after page until it finds the item', async () => {
    expect(await findInPages(read, 'c')).toEqual({ id: 'c' });
    expect(await findInPages(read, 'a')).toEqual({ id: 'a' });
  });

  it('is null when no page holds it, and stops after the page limit', async () => {
    expect(await findInPages(read, 'z')).toBeNull();
    let reads = 0;
    const endless = (cursor: string | null) => {
      reads++;
      return Promise.resolve({ items: [{ id: `x${cursor}` }], next_cursor: String(Number(cursor ?? 0) + 1) });
    };
    expect(await findInPages(endless, 'nope', 3)).toBeNull();
    expect(reads).toBe(3);
  });
});

describe('stateName: a state the page does not know is never shown as another state', () => {
  const states = { requested: 'Requested', confirmed: 'Confirmed' };

  it('names a known state', () => {
    expect(stateName(states, 'confirmed', 'Unknown')).toBe('Confirmed');
  });

  it('an unknown or empty state gets the neutral word, not "Requested"', () => {
    expect(stateName(states, 'later_state', 'Unknown')).toBe('Unknown');
    expect(stateName(states, '', 'Unknown')).toBe('Unknown');
    expect(stateName(states, 'toString', 'Unknown')).toBe('Unknown');
  });
});

describe('refreshAfterAction: after an engagement or booking action every list of that kind is read again', () => {
  const seeded = () => {
    const client = new QueryClient();
    for (const key of [
      ['engagements', 'professional', 'all'],
      ['engagements', 'professional', 'requested'],
      ['engagements', 'one', 'e1'],
      ['engagements', 'one', 'e2'],
      ['activity', 'engagements'],
      ['bookings', 'provider', 'all'],
      ['activity', 'bookings'],
      ['activity', 'viewings'],
    ])
      client.setQueryData(key, { seeded: true });
    return client;
  };
  const stale = (client: QueryClient, key: unknown[]) => client.getQueryState(key)?.isInvalidated;

  it('the workspace lists and the client-side activity list go stale; the answered item and other kinds stay', async () => {
    const client = seeded();
    await refreshAfterAction(client, ['engagements', 'one', 'e1'], 'engagements', null);
    expect(stale(client, ['engagements', 'professional', 'all'])).toBe(true);
    expect(stale(client, ['engagements', 'professional', 'requested'])).toBe(true);
    expect(stale(client, ['activity', 'engagements'])).toBe(true);
    expect(stale(client, ['engagements', 'one', 'e1'])).toBe(false);
    expect(stale(client, ['engagements', 'one', 'e2'])).toBe(false);
    expect(stale(client, ['bookings', 'provider', 'all'])).toBe(false);
    expect(stale(client, ['activity', 'bookings'])).toBe(false);
    expect(stale(client, ['activity', 'viewings'])).toBe(false);
  });

  it('bookings: the provider lists and the requester activity list', async () => {
    const client = seeded();
    await refreshAfterAction(client, ['bookings', 'one', 'b1'], 'bookings', 'generic');
    expect(stale(client, ['bookings', 'provider', 'all'])).toBe(true);
    expect(stale(client, ['activity', 'bookings'])).toBe(true);
    expect(stale(client, ['engagements', 'professional', 'all'])).toBe(false);
  });

  it('when the item changed meanwhile or is gone, the item is read again too', async () => {
    for (const problem of ['changed', 'gone'] as const) {
      const client = seeded();
      await refreshAfterAction(client, ['engagements', 'one', 'e1'], 'engagements', problem);
      expect(stale(client, ['engagements', 'one', 'e1']), problem).toBe(true);
      expect(stale(client, ['engagements', 'one', 'e2']), problem).toBe(false);
    }
  });

  it('with the real keys: a workspace action re-reads its own item on changed, never the customer view of the same id (T324)', async () => {
    for (const [kind, workspace, customer] of [
      ['bookings', businessKeys.booking('b1'), queryKeys.booking('b1')],
      ['engagements', businessKeys.engagement('e1'), queryKeys.engagement('e1')],
    ] as const) {
      const client = new QueryClient();
      client.setQueryData(workspace, { seeded: true });
      client.setQueryData(customer, { seeded: true });
      expect(workspace).not.toEqual(customer);
      await refreshAfterAction(client, workspace, kind, null);
      expect(client.getQueryState(workspace)?.isInvalidated, kind).toBe(false);
      expect(client.getQueryState(customer)?.isInvalidated, kind).toBe(false);
      await refreshAfterAction(client, workspace, kind, 'changed');
      expect(client.getQueryState(workspace)?.isInvalidated, kind).toBe(true);
      expect(client.getQueryState(customer)?.isInvalidated, kind).toBe(false);
    }
  });
});
