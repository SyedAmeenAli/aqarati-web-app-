import { describe, expect, it } from 'vitest';
import { ApiError } from '../../src/api/errors';
import {
  actionsFor,
  changeState,
  filterFrom,
  filterQuery,
  keepsKey,
  keepsRow,
  LISTING_FILTERS,
  needsSalePrice,
  problemOf,
  readsAgain,
  refusedDocuments,
  salePrice,
  stageOf,
  statusTargetsFor,
  type OwnerView,
} from '../../src/features/workspace/listings/model';

type View = OwnerView;
const view = (overrides: Partial<View> = {}): View => ({
  verification_state: 'approved',
  lifecycle_state: 'active',
  rejection_reason: null,
  expires_at: '2027-02-10T08:00:00Z',
  version: 3,
  pending_change: null,
  can_renew: false,
  ...overrides,
});

const conflict = (code: 'ILLEGAL_TRANSITION' | 'VERSION_MISMATCH', detail?: string) =>
  new ApiError('response', 409, code, code, 'req-1', detail ? [{ field: null, code: detail } as never] : []);

describe('stageOf: one state for the owner, as the app (listing_stage.dart)', () => {
  it('an ended listing is ended whatever its review said', () => {
    expect(stageOf(view({ lifecycle_state: 'sold' }))).toBe('sold');
    expect(stageOf(view({ lifecycle_state: 'rented' }))).toBe('rented');
    expect(stageOf(view({ lifecycle_state: 'withdrawn' }))).toBe('withdrawn');
    expect(stageOf(view({ lifecycle_state: 'expired', verification_state: 'approved' }))).toBe('expired');
  });

  it('an active listing takes its review state', () => {
    expect(stageOf(view())).toBe('live');
    expect(stageOf(view({ verification_state: 'pending' }))).toBe('inReview');
    expect(stageOf(view({ verification_state: 'draft' }))).toBe('draft');
    expect(stageOf(view({ verification_state: 'resubmission_required' }))).toBe('needsChanges');
    expect(stageOf(view({ verification_state: 'rejected' }))).toBe('refused');
    expect(stageOf(view({ verification_state: 'hidden' }))).toBe('hidden');
  });

  it('a state this web build does not know is "in review", never "live"', () => {
    expect(stageOf(view({ verification_state: 'something_new' as never }))).toBe('inReview');
    expect(stageOf(view({ lifecycle_state: 'something_new' as never }))).toBe('inReview');
  });
});

describe('a live listing with a pending change set shows both', () => {
  it('stage live and change state pending', () => {
    const live = view({ pending_change: { id: 'c1', state: 'pending', submitted_at: '2026-11-14T10:15:00Z' } });
    expect(stageOf(live)).toBe('live');
    expect(changeState(live)).toBe('pending');
  });

  it('a refused change says so; a decided or replaced one says nothing', () => {
    const at = '2026-11-14T10:15:00Z';
    expect(changeState(view({ pending_change: { id: 'c1', state: 'rejected', submitted_at: at } }))).toBe('refused');
    expect(changeState(view({ pending_change: { id: 'c1', state: 'approved', submitted_at: at } }))).toBeNull();
    expect(changeState(view({ pending_change: { id: 'c1', state: 'superseded', submitted_at: at } }))).toBeNull();
    expect(changeState(view())).toBeNull();
    expect(changeState(view({ pending_change: undefined }))).toBeNull();
  });
});

describe('filters: chips as a query parameter, mapped to the API filters', () => {
  it('lists the chips of the ticket in order, plus needs changes as the app', () => {
    expect(LISTING_FILTERS).toEqual(['all', 'pending', 'live', 'changes', 'needs_changes', 'rejected', 'expired', 'hidden']);
  });

  it('reads only a known value from the URL', () => {
    expect(filterFrom('live')).toBe('live');
    expect(filterFrom(null)).toBe('all');
    expect(filterFrom('<script>')).toBe('all');
    expect(filterFrom('constructor')).toBe('all');
  });

  it('sends the API filters of each chip', () => {
    expect(filterQuery('all')).toEqual({});
    expect(filterQuery('pending')).toEqual({ verification_state: 'pending' });
    expect(filterQuery('live')).toEqual({ verification_state: 'approved', lifecycle_state: 'active' });
    expect(filterQuery('changes')).toEqual({ verification_state: 'approved' });
    expect(filterQuery('needs_changes')).toEqual({ verification_state: 'resubmission_required' });
    expect(filterQuery('rejected')).toEqual({ verification_state: 'rejected' });
    expect(filterQuery('expired')).toEqual({ lifecycle_state: 'expired' });
    expect(filterQuery('hidden')).toEqual({ verification_state: 'hidden' });
  });

  it('"changes pending" keeps only rows with an open change set (the API has no such filter)', () => {
    const at = '2026-11-14T10:15:00Z';
    expect(keepsRow('changes', view({ pending_change: { id: 'c1', state: 'pending', submitted_at: at } }))).toBe(true);
    expect(keepsRow('changes', view())).toBe(false);
    expect(keepsRow('live', view())).toBe(true);
  });
});

describe('actions per state, as the app (listing_management_screen.dart)', () => {
  it('live: edit, availability, mark as, and renew only inside the renewal window', () => {
    expect(actionsFor(view())).toEqual(['edit', 'availability', 'markAs']);
    expect(actionsFor(view({ can_renew: true }))).toEqual(['edit', 'availability', 'markAs', 'renew']);
  });

  it('needs changes: edit and resubmit', () => {
    expect(actionsFor(view({ verification_state: 'resubmission_required' }))).toEqual(['edit', 'resubmit']);
  });

  it('expired: renew inside the window, else nothing', () => {
    expect(actionsFor(view({ lifecycle_state: 'expired', can_renew: true }))).toEqual(['renew']);
    expect(actionsFor(view({ lifecycle_state: 'expired', can_renew: false }))).toEqual([]);
  });

  it('in review, draft, refused, hidden and ended: nothing', () => {
    for (const overrides of [
      { verification_state: 'pending' },
      { verification_state: 'draft' },
      { verification_state: 'rejected' },
      { verification_state: 'hidden' },
      { lifecycle_state: 'sold' },
      { lifecycle_state: 'withdrawn' },
    ] as Partial<View>[]) {
      expect(actionsFor(view(overrides))).toEqual([]);
    }
  });

  it('mark as: rented for rent listings, sold otherwise, withdrawn for all', () => {
    expect(statusTargetsFor('rent')).toEqual(['rented', 'withdrawn']);
    expect(statusTargetsFor('buy')).toEqual(['sold', 'withdrawn']);
    expect(statusTargetsFor('invest')).toEqual(['sold', 'withdrawn']);
  });

  it('only an Aqarati Broker sale asks for the agreed price', () => {
    expect(needsSalePrice('aqarati_broker', 'sold')).toBe(true);
    expect(needsSalePrice('aqarati_broker', 'withdrawn')).toBe(false);
    expect(needsSalePrice('agent', 'sold')).toBe(false);
  });

  it('the agreed price: OMR above zero, sent with exactly three decimals', () => {
    expect(salePrice('180000')).toBe('180000.000');
    expect(salePrice(' 1.5 ')).toBe('1.500');
    expect(salePrice('007.25')).toBe('7.250');
    for (const bad of ['', '0', '0.000', 'abc', '1.2345', '-5', '1,000', '1e5']) expect(salePrice(bad), bad).toBeNull();
  });

  it('lists the refused documents, whose replacement comes first', () => {
    const doc = (id: string, state: string) => ({ id, state, doc_type: 'title_deed', rejection_reason_code: state === 'rejected' ? 'DOC_UNREADABLE' : null });
    const documents = [doc('d1', 'approved'), doc('d2', 'rejected')] as never;
    expect(refusedDocuments(view({ documents })).map((d) => d.id)).toEqual(['d2']);
    expect(refusedDocuments(view())).toEqual([]);
  });
});

describe('problemOf: what a refused action says, and whether the listing is read again', () => {
  it('VERSION_MISMATCH: changed elsewhere, read again', () => {
    expect(problemOf(conflict('VERSION_MISMATCH'))).toBe('stale');
    expect(readsAgain('stale')).toBe(true);
  });

  it('ILLEGAL_TRANSITION: not renewable (too early) or not editable, read again', () => {
    expect(problemOf(conflict('ILLEGAL_TRANSITION', 'NOT_RENEWABLE'))).toBe('notRenewable');
    expect(problemOf(conflict('ILLEGAL_TRANSITION', 'LISTING_NOT_EDITABLE'))).toBe('notEditable');
    expect(problemOf(conflict('ILLEGAL_TRANSITION'))).toBe('notEditable');
    expect(readsAgain('notRenewable')).toBe(true);
    expect(readsAgain('notEditable')).toBe(true);
  });

  it('a refused document not replaced', () => {
    const error = new ApiError('response', 400, 'VALIDATION_FAILED', 'x', 'req', [{ field: 'body.document_ids', code: 'DOCUMENTS_INCOMPLETE' } as never]);
    expect(problemOf(error)).toBe('documentsIncomplete');
  });

  it('no answer, or the same action still running: the outcome is unknown and the key is kept for the retry', () => {
    for (const error of [new ApiError('network', 0), new ApiError('timeout', 0), new ApiError('response', 409, 'IDEMPOTENCY_IN_PROGRESS')]) {
      expect(problemOf(error)).toBe('network');
    }
    expect(keepsKey('network')).toBe(true);
    expect(keepsKey('stale')).toBe(false);
    expect(keepsKey('generic')).toBe(false);
  });

  it('rate limited, and anything else', () => {
    expect(problemOf(new ApiError('response', 429, 'RATE_LIMITED'))).toBe('rateLimited');
    expect(problemOf(new ApiError('response', 500, 'INTERNAL'))).toBe('generic');
    expect(problemOf(new Error('boom'))).toBe('generic');
    expect(readsAgain('generic')).toBe(false);
  });
});
