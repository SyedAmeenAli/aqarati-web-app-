import type { BrowserContext, Route } from '@playwright/test';
import { apiError, FakeBackend, me } from '../session/fake-backend';

// The listings workspace part of the Aqarati API (GET /me/properties, the owner's GET /properties/{id}, status,
// renew, resubmit, availability and the host's viewings), on top of the session stand-ins (../session/fake-backend.ts).
// Synthetic data only: one synthetic agent and their synthetic listings.

const uuid = (n: number) => `0192a1b2-c3d4-7e5f-8a6b-${String(n).padStart(12, '0')}`;

export const IDS = {
  liveChange: uuid(8001),
  inReview: uuid(8002),
  needsChanges: uuid(8003),
  refused: uuid(8004),
  expired: uuid(8005),
  hidden: uuid(8006),
  liveRent: uuid(8007),
  broker: uuid(8008),
  missing: uuid(8999),
  slotFree: uuid(8101),
  slotBooked: uuid(8102),
  slotPast: uuid(8103),
  slotSoon: uuid(8104),
  viewing: uuid(8201),
};

const place = (en: string, ar: string, n: number) => ({ id: uuid(9100 + n), name_en: en, name_ar: ar });
const LOCATION = { governorate: place('Muscat', 'مسقط', 1), wilayat: place('Bawshar', 'بوشر', 2), area: null };

type View = Record<string, unknown> & { verification_state: string; lifecycle_state: string; version: number };
type Listing = Record<string, unknown> & { id: string; title: string; listing_type: string; listed_via: string; owner_view: View };

function listing(id: string, title: string, view: Partial<View>, extra: Record<string, unknown> = {}): Listing {
  return {
    id,
    title,
    price: '185000.000',
    currency: 'OMR',
    category: 'residential',
    listing_type: 'buy',
    property_type: 'villa',
    location: LOCATION,
    point: { lat: 23.58, lng: 58.4 },
    cover_image_url: null,
    badges: [],
    beds: 4,
    baths: 3,
    area_sqm: 320,
    land_sqm: 500,
    listed_at: '2026-11-10T06:00:00Z',
    listed_via: 'agent',
    owner_view: {
      verification_state: 'approved',
      lifecycle_state: 'active',
      rejection_reason: null,
      expires_at: '2027-02-08T08:00:00Z',
      version: 3,
      unit_ref: null,
      pending_change: null,
      documents: [],
      can_renew: false,
      sale: null,
      photo_count: 0,
      lead_count_30d: 4,
      ...view,
    },
    ...extra,
  };
}

function seed(): Listing[] {
  const named = [
    listing(IDS.liveChange, 'Sample villa with a pending change', {
      pending_change: { id: uuid(8301), state: 'pending', submitted_at: '2026-12-01T06:00:00Z' },
      can_renew: true,
      lead_count_30d: 7,
    }),
    listing(IDS.inReview, 'Sample apartment in review', { verification_state: 'pending', expires_at: null, lead_count_30d: 0 }, { property_type: 'apartment', price: '95000.000' }),
    listing(IDS.needsChanges, 'Sample land that needs changes', { verification_state: 'resubmission_required', rejection_reason: 'PHOTOS_MISMATCH', expires_at: null }, { property_type: 'land', beds: null, baths: null }),
    listing(IDS.refused, 'Sample shop that was refused', { verification_state: 'rejected', rejection_reason: 'DUPLICATE_LISTING', expires_at: null }, { category: 'commercial', property_type: 'shop' }),
    listing(IDS.expired, 'Sample villa that expired', { lifecycle_state: 'expired', expires_at: '2026-11-30T08:00:00Z', can_renew: true }),
    listing(IDS.hidden, 'Sample office that is hidden', { verification_state: 'hidden' }, { category: 'commercial', property_type: 'office' }),
    listing(IDS.liveRent, 'Sample apartment for rent', {}, { listing_type: 'rent', property_type: 'apartment', price: '450.000' }),
    listing(IDS.broker, 'Sample Aqarati Broker villa', {}, { listed_via: 'aqarati_broker' }),
  ];
  const more = Array.from({ length: 24 }, (_, i) =>
    listing(uuid(8400 + i), `Sample listing ${i + 1}`, { lead_count_30d: i }, { listed_at: `2026-10-${String(1 + (i % 28)).padStart(2, '0')}T06:00:00Z` }),
  );
  return [...named, ...more];
}

const PAGE_SIZE = 25;

export type Call = { method: string; path: string; query: string; body: unknown; idempotencyKey: string | undefined };
type Answer = { status: number; body: unknown };

export class WorkspaceBackend extends FakeBackend {
  listings = seed();
  /** Answers given before the normal one, per "METHOD /path" with the listing id as {id}. */
  readonly queued = new Map<string, Answer[]>();
  /**
   * 403 ROLE_NOT_APPROVED on every workspace call (a grant that is no longer approved). It tests the API client's
   * generic hook (src/api/client.ts: any 403 ROLE_NOT_APPROVED opens the verification status), not an answer the
   * contract documents for GET /me/properties.
   */
  roleNotApproved = false;
  slots = [
    { slot_id: IDS.slotFree, starts_at: '2026-12-07T05:00:00Z', ends_at: '2026-12-07T05:30:00Z', booked: false },
    { slot_id: IDS.slotBooked, starts_at: '2026-12-08T06:00:00Z', ends_at: '2026-12-08T06:30:00Z', booked: true },
    // Free but already started (the tests' clock is 5 December 2026, 12:00 in Muscat).
    { slot_id: IDS.slotPast, starts_at: '2026-12-03T06:00:00Z', ends_at: '2026-12-03T06:30:00Z', booked: false },
    // Free and starting 5 minutes after the tests' clock.
    { slot_id: IDS.slotSoon, starts_at: '2026-12-05T08:05:00Z', ends_at: '2026-12-05T08:35:00Z', booked: false },
  ];
  readonly calls: Call[] = [];
  private slotSerial = 0;

  constructor(origin: string) {
    super(origin);
    this.meAnswers = [{ status: 200, body: me({ business: true, first: 'Sample', last: 'Agent' }) }];
  }

  queue(key: string, ...answers: Answer[]) {
    this.queued.set(key, [...(this.queued.get(key) ?? []), ...answers]);
  }

  callsTo(method: string, path: string | RegExp) {
    return this.calls.filter((call) => call.method === method && (typeof path === 'string' ? call.path === path : path.test(call.path)));
  }

  override async install(context: BrowserContext) {
    await super.install(context);
    await context.route(/^https:\/\/[^/]+\/api\/v1\/(me\/(properties|viewings)|properties\/[0-9a-f-]{36}(\/(status|renew|resubmit|availability(\/[0-9a-f-]{36})?))?)(\?.*)?$/, (route) =>
      this.handle(route),
    );
  }

  private find(id: string) {
    return this.listings.find((item) => item.id === id);
  }

  private detail(item: Listing) {
    return { ...item, description: 'A synthetic listing for the workspace tests.', images: [], contact: null, slug: 'sample' };
  }

  private async handle(route: Route) {
    const request = route.request();
    if (request.method() === 'OPTIONS') return this.answer(route, 204, undefined);
    const url = new URL(request.url());
    const path = url.pathname.replace(/^\/api\/v1/, '');
    const method = request.method();
    const body = request.postData() ? (JSON.parse(request.postData()!) as Record<string, unknown>) : undefined;
    this.calls.push({ method, path, query: url.search, body, idempotencyKey: request.headers()['idempotency-key'] });
    const ok = (data: unknown, status = 200) => this.answer(route, status, data);
    const fail = (status: number, code: string, details: { field: string; code: string }[] = []) => {
      const error = apiError(status, code).body;
      return ok({ error: { ...error.error, details } }, status);
    };

    if (this.roleNotApproved) return fail(403, 'ROLE_NOT_APPROVED');
    const id = /^\/properties\/([0-9a-f-]{36})/.exec(path)?.[1];
    const key = `${method} ${path.replace(/[0-9a-f-]{36}/, '{id}').replace(/\/[0-9a-f-]{36}$/, '/{slot}')}`;
    const queued = this.queued.get(key)?.shift();
    if (queued) return ok(queued.body, queued.status);
    const query = url.searchParams;

    if (key === 'GET /me/properties') {
      const verification = query.get('verification_state');
      const lifecycle = query.get('lifecycle_state');
      const items = this.listings.filter(
        (item) => (!verification || item.owner_view.verification_state === verification) && (!lifecycle || item.owner_view.lifecycle_state === lifecycle),
      );
      const start = Number(query.get('cursor') ?? 0);
      const size = Number(query.get('limit') ?? PAGE_SIZE);
      const next = start + size < items.length ? String(start + size) : null;
      return ok({ items: items.slice(start, start + size), next_cursor: next });
    }
    if (key === 'GET /me/viewings') {
      const viewing = {
        id: IDS.viewing,
        version: 1,
        state: 'requested',
        my_role: 'host',
        property: { id: IDS.liveChange, title: 'Sample villa with a pending change', cover_image_url: null, location: LOCATION },
        slot: { slot_id: IDS.slotBooked, starts_at: '2026-12-08T06:00:00Z', ends_at: '2026-12-08T06:30:00Z' },
        cancel_reason: null,
        cancelled_by: null,
        other_party: { display_name: 'Sample Buyer', phone_e164: null },
        created_at: '2026-12-04T08:00:00Z',
        updated_at: '2026-12-04T08:00:00Z',
      };
      const other = { ...viewing, id: uuid(8202), property: { ...viewing.property, id: IDS.liveRent, title: 'Another listing' } };
      return ok({ items: [viewing, other], next_cursor: null });
    }

    const item = id ? this.find(id) : undefined;
    if (!item) return fail(404, 'NOT_FOUND');
    const view = item.owner_view;
    const stale = (version: unknown) => version !== view.version;

    switch (key) {
      case 'GET /properties/{id}':
        return ok(this.detail(item));
      case 'POST /properties/{id}/status': {
        const { status, version } = body as { status: string; version: number };
        if (stale(version)) return fail(409, 'VERSION_MISMATCH');
        if (view.verification_state !== 'approved' || view.lifecycle_state !== 'active') return fail(409, 'ILLEGAL_TRANSITION', [{ field: 'status', code: 'LISTING_NOT_EDITABLE' }]);
        view.lifecycle_state = status;
        view.version++;
        return ok(this.detail(item));
      }
      case 'POST /properties/{id}/renew':
        if (!view.can_renew) return fail(409, 'ILLEGAL_TRANSITION', [{ field: 'property_id', code: 'NOT_RENEWABLE' }]);
        view.lifecycle_state = 'active';
        view.expires_at = '2027-03-05T08:00:00Z';
        view.can_renew = false;
        view.version++;
        return ok(this.detail(item));
      case 'POST /properties/{id}/resubmit': {
        const { version } = body as { version: number };
        if (stale(version)) return fail(409, 'VERSION_MISMATCH');
        if (view.verification_state !== 'resubmission_required') return fail(409, 'ILLEGAL_TRANSITION', [{ field: 'property_id', code: 'LISTING_NOT_EDITABLE' }]);
        view.verification_state = 'pending';
        view.rejection_reason = null;
        view.version++;
        return ok(this.detail(item));
      }
      case 'GET /properties/{id}/availability': {
        const from = Date.parse(query.get('from') ?? '');
        const to = Date.parse(query.get('to') ?? '');
        if (Number.isNaN(from) || Number.isNaN(to) || to <= from) return fail(400, 'VALIDATION_FAILED');
        const items = this.slots.filter((slot) => Date.parse(slot.starts_at) >= from && Date.parse(slot.starts_at) < to);
        return ok({ items: [...items].sort((a, b) => a.starts_at.localeCompare(b.starts_at)) });
      }
      case 'POST /properties/{id}/availability': {
        const { slots } = body as { slots: { starts_at: string; ends_at: string }[] };
        const added = slots.map((slot) => ({ slot_id: uuid(8500 + ++this.slotSerial), starts_at: slot.starts_at.replace('.000Z', 'Z'), ends_at: slot.ends_at.replace('.000Z', 'Z'), booked: false }));
        this.slots.push(...added);
        return ok({ items: added }, 201);
      }
      case 'DELETE /properties/{id}/availability/{slot}': {
        const slotId = path.split('/').pop();
        const slot = this.slots.find((candidate) => candidate.slot_id === slotId);
        if (!slot) return fail(404, 'NOT_FOUND');
        if (slot.booked) return fail(409, 'SLOT_TAKEN');
        this.slots = this.slots.filter((candidate) => candidate !== slot);
        return this.answer(route, 204, undefined);
      }
      default:
        return fail(404, 'NOT_FOUND');
    }
  }
}
