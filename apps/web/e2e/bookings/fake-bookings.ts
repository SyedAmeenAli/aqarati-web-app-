import type { BrowserContext, Route } from '@playwright/test';
import { apiError, FakeBackend } from '../session/fake-backend';
import { FIRM, PROVIDER } from '../public/servers';

// The bookings, engagements and reviews part of the Aqarati API (POST /maintenance/bookings, GET /me/bookings,
// PATCH /maintenance/bookings/{id}, POST /professionals/{id}/engagements, GET /me/engagements, PATCH
// /engagements/{id}, POST /reviews, GET /me/reviews, PATCH /reviews/{id}, POST /reviews/{id}/reports), on top of the
// session stand-ins (../session/fake-backend.ts). The public pages come from the fake renderer API. Names only: no
// phone or email anywhere. Synthetic data only.

const uuid = (n: number) => `0192a1b2-c3d4-7e5f-8a6b-${String(n).padStart(12, '0')}`;

export const IDS = {
  bookingRequested: uuid(8101),
  bookingConfirmed: uuid(8102),
  bookingCompleted: uuid(8103),
  bookingSystem: uuid(8104),
  bookingReviewed: uuid(8105),
  bookingProvider: uuid(8106),
  engagementRequested: uuid(8201),
  engagementConfirmed: uuid(8202),
  engagementExpired: uuid(8203),
  /** The caller's published review of the provider: the same id as on the provider's public page. */
  reviewPublished: '0192f3a1-7b2c-7d4e-9f10-000000000500',
  reviewPending: uuid(8302),
  reviewRemoved: uuid(8303),
  missing: uuid(8999),
};

/** A provider that reviewed nothing yet (Write a review shows), and one the caller already reviewed. */
export const OTHER_PROVIDER = { id: '0192f3a1-7b2c-7d4e-9f10-000000000620', name: 'Clear Water Pools' };
/** One of the provider's published reviews on its public page (fake-renderer-api.mjs). */
export const PUBLIC_REVIEW = { id: '0192f3a1-7b2c-7d4e-9f10-000000000501', name: 'Reviewer 2' };
/** The caller's own review shown on the provider's public page (IDS.reviewPublished). */
export const OWN_PUBLIC_REVIEW = { id: '0192f3a1-7b2c-7d4e-9f10-000000000500', name: 'Aisha K.' };

export type Call = { method: string; path: string; query: string; body: unknown; idempotencyKey: string | undefined };
type Answer = { status: number; body: unknown };

const provider = (id = PROVIDER.id, name = PROVIDER.name) => ({ id, name, logo_url: null });

type Booking = {
  id: string;
  state: string;
  my_role: 'requester' | 'provider';
  provider: ReturnType<typeof provider>;
  requester: { display_name: string };
  category: string;
  date: string;
  preferred_window: string;
  notes: string | null;
  cancelled_by: string | null;
  created_at: string;
  updated_at: string;
};

function booking(id: string, state: string, extra: Partial<Booking> = {}): Booking {
  return {
    id,
    state,
    my_role: 'requester',
    provider: provider(),
    requester: { display_name: 'Sample Buyer' },
    category: 'plumber',
    date: '2026-12-09',
    preferred_window: 'morning',
    notes: 'Kitchen sink is leaking.',
    cancelled_by: null,
    created_at: '2026-12-04T08:00:00Z',
    updated_at: '2026-12-04T08:00:00Z',
    ...extra,
  };
}

type Engagement = {
  id: string;
  state: string;
  my_role: 'client' | 'professional';
  professional: { id: string; name: string; logo_url: null };
  client: { display_name: string };
  note: string | null;
  expires_at: string;
  confirmed_at: string | null;
  review_until: string | null;
  created_at: string;
  updated_at: string;
};

function engagement(id: string, state: string, extra: Partial<Engagement> = {}): Engagement {
  return {
    id,
    state,
    my_role: 'client',
    professional: { id: FIRM.id, name: FIRM.name, logo_url: null },
    client: { display_name: 'Sample Buyer' },
    note: 'Villa extension in Bawshar.',
    expires_at: '2026-12-18T08:00:00Z',
    confirmed_at: null,
    review_until: null,
    created_at: '2026-12-04T08:00:00Z',
    updated_at: '2026-12-04T08:00:00Z',
    ...extra,
  };
}

type Review = {
  id: string;
  state: string;
  stars: number;
  comment: string;
  target: { kind: string; id: string; name: string };
  created_at: string;
  edited_at: string | null;
  version: number;
};

/** The tests' clock: Saturday 5 December 2026, 12:00 in Muscat. */
export const NOW = new Date('2026-12-05T08:00:00Z');

export class BookingsBackend extends FakeBackend {
  readonly calls: Call[] = [];
  readonly queued = new Map<string, Answer[]>();
  /** Milliseconds before a POST is answered (a double click lands meanwhile). */
  postDelayMs = 0;
  bookings: Booking[] = [
    booking(IDS.bookingRequested, 'requested'),
    booking(IDS.bookingConfirmed, 'confirmed', { preferred_window: 'evening' }),
    booking(IDS.bookingCompleted, 'completed', { date: '2026-12-01', category: 'pool', provider: provider(OTHER_PROVIDER.id, OTHER_PROVIDER.name) }),
    booking(IDS.bookingSystem, 'cancelled', { cancelled_by: 'system', date: '2026-12-10' }),
    booking(IDS.bookingReviewed, 'completed', { date: '2026-11-20' }),
    booking(IDS.bookingProvider, 'requested', { my_role: 'provider', requester: { display_name: 'Sample Client' } }),
  ];
  engagements: Engagement[] = [
    engagement(IDS.engagementRequested, 'requested'),
    engagement(IDS.engagementConfirmed, 'confirmed', { confirmed_at: '2026-12-02T08:00:00Z', review_until: '2027-01-31T08:00:00Z' }),
    engagement(IDS.engagementExpired, 'expired', { expires_at: '2026-11-30T08:00:00Z' }),
  ];
  reviews: Review[] = [
    { id: IDS.reviewPublished, state: 'published', stars: 4, comment: 'Fixed the leak quickly and left the kitchen clean.', target: { kind: 'provider', id: PROVIDER.id, name: PROVIDER.name }, created_at: '2026-11-22T08:00:00Z', edited_at: null, version: 2 },
    { id: IDS.reviewPending, state: 'pending_moderation', stars: 5, comment: 'Clear plans and steady updates every week.', target: { kind: 'professional', id: '0192f3a1-7b2c-7d4e-9f10-000000000302', name: 'Al Noor Developers' }, created_at: '2026-12-03T08:00:00Z', edited_at: null, version: 0 },
    { id: IDS.reviewRemoved, state: 'removed', stars: 1, comment: 'Removed text for the synthetic test.', target: { kind: 'provider', id: '0192f3a1-7b2c-7d4e-9f10-000000000603', name: 'Cool Air Services' }, created_at: '2026-10-01T08:00:00Z', edited_at: null, version: 1 },
  ];
  /** Public review ids this account wrote (the API answers 404 to its report). */
  ownPublic = new Set([OWN_PUBLIC_REVIEW.id]);
  reported = new Set<string>();

  constructor(origin: string) {
    super(origin);
  }

  queue(key: string, ...answers: Answer[]) {
    this.queued.set(key, [...(this.queued.get(key) ?? []), ...answers]);
  }

  callsTo(method: string, path: string | RegExp) {
    return this.calls.filter((call) => call.method === method && (typeof path === 'string' ? call.path === path : path.test(call.path)));
  }

  override async install(context: BrowserContext) {
    await super.install(context);
    await context.route(
      /^https:\/\/[^/]+\/api\/v1\/(maintenance\/categories|maintenance\/bookings(\/[^/?]+)?|me\/(bookings|engagements|reviews)|professionals\/[0-9a-f-]{36}\/engagements|engagements\/[^/?]+|reviews(\/[^/?]+(\/reports)?)?)(\?.*)?$/,
      (route) => this.handle(route),
    );
  }

  private page<T extends { id: string }>(items: T[], query: URLSearchParams) {
    const limit = Number(query.get('limit') ?? 25);
    const start = query.get('cursor') ? Number(query.get('cursor')) : 0;
    const slice = items.slice(start, start + limit);
    return { items: slice, next_cursor: start + limit < items.length ? String(start + limit) : null };
  }

  private async handle(route: Route) {
    const request = route.request();
    if (request.method() === 'OPTIONS') return this.answer(route, 204, undefined);
    const url = new URL(request.url());
    const path = url.pathname.replace(/^\/api\/v1/, '');
    const method = request.method();
    const headers = request.headers();
    const body = request.postData() ? (JSON.parse(request.postData()!) as Record<string, unknown>) : undefined;
    this.calls.push({ method, path, query: url.search, body, idempotencyKey: headers['idempotency-key'] });
    const ok = (data: unknown, status = 200) => this.answer(route, status, data);
    const fail = (status: number, code: string, details: { field: string; code: string }[] = []) =>
      ok({ error: { ...apiError(status, code).body.error, details } }, status);
    if (method === 'POST' && this.postDelayMs) await new Promise((resolve) => setTimeout(resolve, this.postDelayMs));

    const key = `${method} ${path.replace(/[0-9a-f-]{36}/g, '{id}')}`;
    const queued = this.queued.get(key)?.shift();
    if (queued) return ok(queued.body, queued.status);
    const query = url.searchParams;
    const id = (/[0-9a-f-]{36}/.exec(path) ?? [''])[0];

    switch (key) {
      // The service names of a booking page (read in the browser with the user's token).
      case 'GET /maintenance/categories':
        return ok([
          { key: 'plumber', name_en: 'Plumber', name_ar: 'سباك', icon_key: 'plumber', sort_order: 1, price_from_omr: null, price_to_omr: null, active: true },
          { key: 'pool', name_en: 'Pool', name_ar: 'مسابح', icon_key: 'pool', sort_order: 2, price_from_omr: null, price_to_omr: null, active: true },
          { key: 'ac', name_en: 'AC', name_ar: 'تكييف', icon_key: 'ac', sort_order: 3, price_from_omr: null, price_to_omr: null, active: true },
        ]);
      case 'POST /maintenance/bookings': {
        const { provider_id, category, date, preferred_window, notes } = body as Record<string, string>;
        if (provider_id !== PROVIDER.id) return fail(404, 'NOT_FOUND');
        if (!['plumber', 'ac'].includes(category!)) return fail(400, 'VALIDATION_FAILED', [{ field: 'category', code: 'NOT_OFFERED' }]);
        if (date! <= '2026-12-05') return fail(400, 'VALIDATION_FAILED', [{ field: 'date', code: 'NOT_IN_FUTURE' }]);
        const created = booking(uuid(8150 + this.bookings.length), 'requested', { category, date, preferred_window, notes: notes ?? null });
        this.bookings.unshift(created);
        return ok(created, 201);
      }
      case 'GET /me/bookings':
        return ok(this.page(this.bookings.filter((item) => item.my_role === query.get('as')), query));
      case 'PATCH /maintenance/bookings/{id}': {
        const found = this.bookings.find((item) => item.id === id);
        if (!found) return fail(404, 'NOT_FOUND');
        const { action } = body as { action: string };
        if (action === 'cancel' && ['requested', 'confirmed'].includes(found.state) && found.my_role === 'requester') {
          Object.assign(found, { state: 'cancelled', cancelled_by: 'requester', updated_at: '2026-12-05T08:00:00Z' });
          return ok(found);
        }
        return fail(409, 'ILLEGAL_TRANSITION');
      }
      case 'POST /professionals/{id}/engagements': {
        if (!path.includes(FIRM.id)) return fail(404, 'NOT_FOUND');
        const created = engagement(uuid(8250 + this.engagements.length), 'requested', { note: (body as { note?: string }).note ?? null });
        this.engagements.unshift(created);
        return ok(created, 201);
      }
      case 'GET /me/engagements':
        return ok(this.page(this.engagements.filter((item) => item.my_role === query.get('as')), query));
      case 'PATCH /engagements/{id}': {
        const found = this.engagements.find((item) => item.id === id);
        if (!found) return fail(404, 'NOT_FOUND');
        if ((body as { action: string }).action === 'cancel' && found.state === 'requested') {
          Object.assign(found, { state: 'cancelled', updated_at: '2026-12-05T08:00:00Z' });
          return ok(found);
        }
        return fail(409, 'ILLEGAL_TRANSITION');
      }
      case 'POST /reviews': {
        const { provider_id, booking_id, professional_id, engagement_id, stars, comment } = body as Record<string, string | number>;
        const targetId = (provider_id ?? professional_id) as string;
        const reference = this.bookings.find((item) => item.id === booking_id) ?? this.engagements.find((item) => item.id === engagement_id);
        if (!reference || !['completed', 'confirmed'].includes(reference.state)) return fail(422, 'REVIEW_NOT_ELIGIBLE');
        if (this.reviews.some((item) => item.target.id === targetId && item.state !== 'removed')) return fail(409, 'CONFLICT');
        const name = 'provider' in reference ? reference.provider.name : reference.professional.name;
        const created: Review = {
          id: uuid(8350 + this.reviews.length),
          state: 'pending_moderation',
          stars: stars as number,
          comment: comment as string,
          target: { kind: provider_id ? 'provider' : 'professional', id: targetId, name },
          created_at: '2026-12-05T08:00:00Z',
          edited_at: null,
          version: 0,
        };
        this.reviews.unshift(created);
        return ok({ id: created.id, state: created.state }, 201);
      }
      case 'GET /me/reviews':
        return ok(this.page(this.reviews, query));
      case 'PATCH /reviews/{id}': {
        const found = this.reviews.find((item) => item.id === id);
        if (!found) return fail(404, 'NOT_FOUND');
        const { version, stars, comment } = body as { version: number; stars?: number; comment?: string };
        if (found.state === 'removed') return fail(409, 'ILLEGAL_TRANSITION');
        if (version !== found.version) return fail(409, 'VERSION_MISMATCH');
        Object.assign(found, { state: 'pending_moderation', version: found.version + 1, edited_at: '2026-12-05T08:00:00Z' }, stars ? { stars } : {}, comment ? { comment } : {});
        return ok(found);
      }
      case 'POST /reviews/{id}/reports': {
        if (this.ownPublic.has(id)) return fail(404, 'NOT_FOUND');
        if (this.reported.has(id)) return fail(409, 'CONFLICT');
        this.reported.add(id);
        return ok({ id: uuid(8400 + this.reported.size), reason: (body as { reason: string }).reason, state: 'open', created_at: '2026-12-05T08:00:00Z' }, 201);
      }
      default:
        return fail(404, 'NOT_FOUND');
    }
  }
}
