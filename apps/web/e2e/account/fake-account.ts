import type { BrowserContext, Request, Route } from '@playwright/test';
import { apiError, FakeBackend, FLAGS, me } from '../session/fake-backend';

// The home, activity, notifications and account parts of the Aqarati API, on top of the session stand-ins
// (../session/fake-backend.ts). Synthetic data only. One instance may serve several browser contexts (two
// "devices" of the same account).

const uuid = (n: number) => `0192a1b2-c3d4-7e5f-8a6b-${String(n).padStart(12, '0')}`;
export const LISTING_ID = uuid(7001);
export const VIEWING_IDS = Array.from({ length: 27 }, (_, i) => uuid(7100 + i));
export const BOOKING_ID = uuid(7201);
export const ENGAGEMENT_ID = uuid(7301);
export const REVIEW_ID = uuid(7401);
export const NOTIFICATION_IDS = { viewing: uuid(7501), hiddenListing: uuid(7502), account: uuid(7503) };

const place = (en: string, ar: string, n: number) => ({ id: uuid(9000 + n), name_en: en, name_ar: ar });
const LOCATION = { governorate: place('Muscat', 'مسقط', 1), wilayat: place('Bawshar', 'بوشر', 2), area: null };

export const LISTINGS = [
  { id: LISTING_ID, title: 'Sample villa in Bawshar', price: '185000.000', listing_type: 'buy', property_type: 'villa', badges: ['verified'] },
  { id: uuid(7002), title: 'Sample apartment in Qurum', price: '450.000', listing_type: 'rent', property_type: 'apartment', badges: [] },
].map((item, i) => ({
  ...item,
  currency: 'OMR',
  category: 'residential',
  location: LOCATION,
  point: { lat: 23.58 + i / 100, lng: 58.4 },
  cover_image_url: null,
  beds: 3,
  baths: 2,
  area_sqm: 250,
  land_sqm: null,
  listed_at: '2026-11-28T08:00:00Z',
  slug: `sample-${i + 1}`,
}));

const STATES = ['requested', 'confirmed', 'completed', 'declined', 'cancelled'] as const;

function viewing(id: string, i: number) {
  return {
    id,
    version: 1,
    state: STATES[i % STATES.length],
    my_role: 'requester',
    property: { id: LISTING_ID, title: `Sample villa ${i + 1}`, cover_image_url: null, location: LOCATION },
    slot: { slot_id: uuid(7700 + i), starts_at: `2026-12-${String(10 + (i % 15)).padStart(2, '0')}T06:00:00Z`, ends_at: `2026-12-${String(10 + (i % 15)).padStart(2, '0')}T06:30:00Z` },
    cancel_reason: null,
    cancelled_by: null,
    other_party: { display_name: 'Sample Host', phone_e164: null },
    created_at: '2026-11-20T08:00:00Z',
    updated_at: '2026-11-20T08:00:00Z',
  };
}

const COMPANY = { id: uuid(7601), name: 'Sample Maintenance Co', logo_url: null };

export const BOOKING = {
  id: BOOKING_ID,
  state: 'confirmed',
  my_role: 'requester',
  provider: COMPANY,
  requester: { display_name: 'Sample Buyer' },
  category: 'plumbing',
  date: '2026-12-15',
  preferred_window: 'morning',
  notes: null,
  cancelled_by: null,
  created_at: '2026-11-25T08:00:00Z',
  updated_at: '2026-11-25T08:00:00Z',
};

export const ENGAGEMENT = {
  id: ENGAGEMENT_ID,
  state: 'requested',
  my_role: 'client',
  professional: { id: uuid(7602), name: 'Sample Design Studio', logo_url: null },
  client: { display_name: 'Sample Buyer' },
  note: null,
  expires_at: '2026-12-18T08:00:00Z',
  confirmed_at: null,
  review_until: null,
  created_at: '2026-12-04T08:00:00Z',
  updated_at: '2026-12-04T08:00:00Z',
};

export const REVIEW = {
  id: REVIEW_ID,
  state: 'published',
  stars: 4,
  comment: 'Quick and tidy work.',
  target: { kind: 'provider', id: COMPANY.id, name: COMPANY.name },
  created_at: '2026-11-30T08:00:00Z',
  edited_at: null,
  version: 1,
};

type Notification = { id: string; category: string; title: string; body: string; deep_link: string | null; created_at: string; read_at: string | null };

export const NOTIFICATIONS = (): Notification[] => [
  {
    id: NOTIFICATION_IDS.viewing,
    category: 'viewing',
    title: 'Viewing confirmed',
    body: 'Your viewing of Sample villa 1 is confirmed.',
    deep_link: `aqarati://viewings/${VIEWING_IDS[0]}`,
    created_at: '2026-12-04T07:00:00Z',
    read_at: null,
  },
  {
    id: NOTIFICATION_IDS.hiddenListing,
    category: 'updates',
    title: 'Listing hidden',
    body: 'One of your listings was hidden.',
    deep_link: `aqarati://workspace/listings/${LISTING_ID}`,
    created_at: '2026-12-03T07:00:00Z',
    read_at: null,
  },
  {
    id: NOTIFICATION_IDS.account,
    category: 'account',
    title: 'Welcome to Aqarati',
    body: 'Your account is ready.',
    deep_link: null,
    created_at: '2026-12-01T07:00:00Z',
    read_at: '2026-12-01T08:00:00Z',
  },
];

const PAGE_SIZE = 25;

/** One page of items after the opaque cursor (the index of the next item). */
function page<T>(items: T[], cursor: string | null, size = PAGE_SIZE) {
  const start = cursor ? Number(cursor) : 0;
  const next = start + size < items.length ? String(start + size) : null;
  return { items: items.slice(start, start + size), next_cursor: next };
}

/** The claims of the synthetic ID token in an Authorization header. */
function claims(request: Request): { iat: number; auth_time: number } | null {
  const token = /^Bearer [^.]+\.([^.]+)\./.exec(request.headers()['authorization'] ?? '')?.[1];
  return token ? (JSON.parse(Buffer.from(token, 'base64url').toString()) as { iat: number; auth_time: number }) : null;
}

export type Call = { method: string; path: string; query: string; body: unknown };

export class AccountBackend extends FakeBackend {
  role: 'buyer' | 'agent' = 'buyer';
  first = 'Sample';
  last = 'Buyer';
  locale = 'en';
  phone = '+96890000101';
  deleted = false;
  /** Seconds since the epoch: tokens issued before it are refused (log out of all devices). */
  revokedAt = 0;
  /** DELETE /me needs a sign-in within this many seconds (the API's 5 minutes). */
  recentSignInSeconds = 300;
  notifications = NOTIFICATIONS();
  preferences = ['updates', 'promotions'].flatMap((category) =>
    ['push', 'email', 'sms'].map((channel) => ({ category, channel, enabled: !(category === 'promotions' && channel === 'email') })),
  );
  readonly calls: Call[] = [];

  currentMe() {
    const body = me({ business: this.role === 'agent', first: this.first, last: this.last, state: this.deleted ? 'deleted' : 'active' });
    return { ...body, user: { ...body.user, preferred_locale: this.locale, phone: this.phone } };
  }

  callsTo(method: string, path: string | RegExp) {
    return this.calls.filter((call) => call.method === method && (typeof path === 'string' ? call.path === path : path.test(call.path)));
  }

  override async install(context: BrowserContext) {
    await super.install(context);
    await context.route(/^https:\/\/[^/]+\/api\/v1\/(me(\/[a-z-]+)?|properties|notifications(\/[^/?]+\/read)?|auth\/[a-z-]+(\/start)?|app\/config)(\?.*)?$/, (route) =>
      this.handle(route),
    );
  }

  private async handle(route: Route) {
    const request = route.request();
    if (request.method() === 'OPTIONS') return this.answer(route, 204, undefined);
    const url = new URL(request.url());
    const path = url.pathname.replace(/^\/api\/v1/, '');
    const method = request.method();
    const body = request.postData() ? (JSON.parse(request.postData()!) as Record<string, unknown>) : undefined;
    this.calls.push({ method, path, query: url.search, body });
    if (path === '/me') this.apiRequests.push(request);

    if (path === '/app/config') return this.answer(route, 200, { min_supported_version: null, min_web_build: this.minWebBuild, flags: FLAGS });

    const token = claims(request);
    if (!token) return this.answer(route, 401, apiError(401, 'UNAUTHENTICATED').body);
    if (token.iat < this.revokedAt) return this.answer(route, 401, apiError(401, 'SESSION_REVOKED').body);
    const ok = (data: unknown, status = 200) => this.answer(route, status, data);
    const query = url.searchParams;

    switch (`${method} ${path.replace(/[0-9a-f-]{36}/, '{id}')}`) {
      case 'GET /me':
        return ok(this.currentMe());
      case 'PATCH /me': {
        const changes = body as { first_name?: string; last_name?: string; preferred_locale?: string };
        if (changes.first_name !== undefined) this.first = changes.first_name;
        if (changes.last_name !== undefined) this.last = changes.last_name;
        if (changes.preferred_locale !== undefined) this.locale = changes.preferred_locale;
        return ok(this.currentMe().user);
      }
      case 'DELETE /me':
        if (Date.now() / 1000 - token.auth_time > this.recentSignInSeconds) {
          return this.answer(route, 403, {
            error: { code: 'FORBIDDEN', message: 'FORBIDDEN', request_id: 'req-recent', details: [{ field: 'auth_time', code: 'RECENT_SIGN_IN_REQUIRED' }] },
          });
        }
        this.deleted = true;
        return ok({ deletion_scheduled_at: '2027-01-03T08:00:00Z' }, 202);
      case 'POST /auth/log-out-all':
        this.revokedAt = Math.ceil(Date.now() / 1000);
        return ok(undefined, 204);
      case 'POST /auth/verify-phone/start':
        return ok({ channel: 'whatsapp', resend_after_seconds: 30, expires_in_seconds: 300 }, 202);
      case 'POST /auth/verify-phone': {
        const start = this.callsTo('POST', '/auth/verify-phone/start').at(-1)?.body as { phone?: string } | undefined;
        if ((body as { code?: string }).code !== '246810') return this.answer(route, 401, apiError(401, 'OTP_INVALID').body);
        if (start?.phone) this.phone = start.phone;
        return ok({ account_state: 'active' });
      }
      case 'GET /properties':
        return ok({ items: LISTINGS, next_cursor: null, truncated: false });
      case 'GET /me/viewings':
        return ok(page(VIEWING_IDS.map(viewing), query.get('cursor')));
      case 'GET /me/bookings':
        return ok(page([BOOKING], query.get('cursor')));
      case 'GET /me/engagements':
        return ok(page([ENGAGEMENT], query.get('cursor')));
      case 'GET /me/reviews':
        return ok(page([REVIEW], query.get('cursor')));
      case 'GET /notifications': {
        const items = query.get('unread') === 'true' ? this.notifications.filter((item) => !item.read_at) : this.notifications;
        return ok({ ...page(items, query.get('cursor'), Number(query.get('limit') ?? PAGE_SIZE)), unread_count: this.notifications.filter((item) => !item.read_at).length });
      }
      case 'POST /notifications/{id}/read': {
        const item = this.notifications.find((one) => path.includes(one.id));
        if (!item) return this.answer(route, 404, apiError(404, 'NOT_FOUND').body);
        item.read_at = '2026-12-04T08:00:00Z';
        return ok(undefined, 204);
      }
      case 'GET /me/notification-preferences':
        return ok({ items: this.preferences });
      case 'PATCH /me/notification-preferences': {
        for (const change of (body as { items: { category: string; channel: string; enabled: boolean }[] }).items) {
          const found = this.preferences.find((item) => item.category === change.category && item.channel === change.channel);
          if (found) found.enabled = change.enabled;
        }
        return ok({ items: this.preferences });
      }
      default:
        return this.answer(route, 404, apiError(404, 'NOT_FOUND').body);
    }
  }
}
