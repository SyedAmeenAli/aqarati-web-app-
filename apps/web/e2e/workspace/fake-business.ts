import type { BrowserContext, Route } from '@playwright/test';
import { apiError, FakeBackend, me } from '../session/fake-backend';

// The business part of the Aqarati API (W6 part 3): the company profile and its logo, a developer's projects, the
// company's engagements and a provider's bookings, plus the public places and service categories they use, on top of
// the session stand-ins (../session/fake-backend.ts). Every route matches any https host, so the specs run against
// staging too. Synthetic data only: synthetic companies, clients and customers.

const uuid = (n: number) => `0192a1b2-c3d4-7e5f-8a6b-${String(n).padStart(12, '0')}`;

export const BIZ = {
  org: uuid(7001),
  serviceOrg: uuid(7005),
  grant: uuid(7002),
  brokerGrant: uuid(7003),
  muscat: uuid(9101),
  bawshar: uuid(9102),
  seeb: uuid(9103),
  dhofar: uuid(9104),
  salalah: uuid(9105),
  qurum: uuid(9106),
  projectLive: uuid(6001),
  projectChange: uuid(6002),
  projectReview: uuid(6003),
  projectRefused: uuid(6004),
  engagementRequested: uuid(5001),
  engagementConfirmed: uuid(5002),
  engagementExpired: uuid(5003),
  bookingRequested: uuid(4001),
  bookingConfirmed: uuid(4002),
  bookingCompleted: uuid(4003),
  bookingCancelledMeanwhile: uuid(4004),
};

/** provider: a maintenance provider alone (its own workspace, as the app's T293); mixed: a construction firm whose owner also runs a maintenance company. */
export type Persona = 'development' | 'construction' | 'provider' | 'mixed' | 'broker';

const GRANTS: Record<Persona, { role: string; role_subtype: string | null; organization_id: string | null }[]> = {
  development: [{ role: 'professional', role_subtype: 'development', organization_id: BIZ.org }],
  construction: [{ role: 'professional', role_subtype: 'construction', organization_id: BIZ.org }],
  provider: [{ role: 'provider', role_subtype: null, organization_id: BIZ.org }],
  // The provider grant first: the profile still shows the professional company.
  mixed: [
    { role: 'provider', role_subtype: null, organization_id: BIZ.serviceOrg },
    { role: 'professional', role_subtype: 'construction', organization_id: BIZ.org },
  ],
  broker: [{ role: 'seller', role_subtype: 'aqarati_broker', organization_id: null }],
};

function meFor(persona: Persona) {
  const base = me({ business: true, first: 'Sample', last: 'Owner' });
  const grants = GRANTS[persona].map((grant, i) => ({
    id: persona === 'broker' ? BIZ.brokerGrant : i === 0 ? BIZ.grant : uuid(7010 + i),
    ...grant,
    state: 'approved',
    rejection_reason: null,
  }));
  const organizations = [
    { id: BIZ.org, name: persona === 'provider' ? 'Sample Maintenance LLC' : 'Sample Developments LLC', state: 'approved', member_role: 'owner' },
    { id: BIZ.serviceOrg, name: 'Sample Services LLC', state: 'approved', member_role: 'owner' },
  ];
  return {
    ...base,
    roles: ['buyer', ...new Set(grants.map((grant) => grant.role))],
    role_grants: grants,
    organizations: organizations.filter((org) => grants.some((grant) => grant.organization_id === org.id)),
  };
}

const LOCATIONS = {
  governorates: [
    {
      id: BIZ.muscat,
      name_en: 'Muscat',
      name_ar: 'مسقط',
      wilayats: [
        { id: BIZ.bawshar, name_en: 'Bawshar', name_ar: 'بوشر', areas: [{ id: BIZ.qurum, name_en: 'Al Qurum', name_ar: 'القرم' }] },
        { id: BIZ.seeb, name_en: 'Seeb', name_ar: 'السيب', areas: [] },
      ],
    },
    { id: BIZ.dhofar, name_en: 'Dhofar', name_ar: 'ظفار', wilayats: [{ id: BIZ.salalah, name_en: 'Salalah', name_ar: 'صلالة', areas: [] }] },
  ],
};

const CATEGORIES = [
  { key: 'plumber', name_en: 'Plumber', name_ar: 'سباك', sort_order: 1 },
  { key: 'ac', name_en: 'AC technician', name_ar: 'فني تكييف', sort_order: 2 },
  { key: 'pool', name_en: 'Pool cleaning', name_ar: 'تنظيف المسابح', sort_order: 3 },
  { key: 'kitchen', name_en: 'Kitchen fitting', name_ar: 'تركيب المطابخ', sort_order: 4 },
];

const place = (id: string) => {
  for (const governorate of LOCATIONS.governorates) {
    const wilayat = governorate.wilayats.find((candidate) => candidate.id === id);
    if (wilayat) return { governorate: { id: governorate.id, name_en: governorate.name_en, name_ar: governorate.name_ar }, wilayat: { id: wilayat.id, name_en: wilayat.name_en, name_ar: wilayat.name_ar } };
  }
  return null;
};

type Rec = Record<string, unknown>;
type Project = Rec & { id: string; version: number; verification_state: string; pending_change: Rec | null };
type Item = Rec & { id: string; state: string; my_role: string };
/** status 0: no answer at all (the connection fails). */
type Answer = { status: number; body: unknown };
export type BizCall = { method: string; path: string; query: string; body: unknown; contentType: string | undefined; idempotencyKey: string | undefined };

const MATERIAL = ['name', 'cr_number', 'licence_number', 'address', 'service_type', 'hq_location', 'service_categories', 'service_area_wilayat_ids'];
const ID = /[0-9a-f-]{36}/;

function project(id: string, name: string, extra: Rec = {}): Project {
  return {
    id,
    version: 2,
    name,
    property_type: 'villa',
    bedrooms: 4,
    bathrooms: 3,
    land_sqm: 500,
    area_sqm: 320,
    location_names: { ...place(BIZ.seeb)!, area: null },
    location: { lat: 23.67, lng: 58.18 },
    verification_state: 'approved',
    rejection_reason: null,
    pending_change: null,
    created_at: '2026-11-01T06:00:00Z',
    updated_at: '2026-11-01T06:00:00Z',
    owner_type: 'development',
    ...extra,
  };
}

const COMPANY = { id: BIZ.org, name: 'Sample Developments LLC', logo_url: null };

function engagement(id: string, client: string, state: string, extra: Rec = {}): Item {
  return {
    id,
    state,
    my_role: 'professional',
    professional: COMPANY,
    client: { display_name: client },
    note: null,
    expires_at: '2026-12-18T08:00:00Z',
    confirmed_at: null,
    review_until: null,
    created_at: '2026-12-04T08:00:00Z',
    updated_at: '2026-12-04T08:00:00Z',
    ...extra,
  };
}

function booking(id: string, customer: string, state: string, extra: Rec = {}): Item {
  return {
    id,
    state,
    my_role: 'provider',
    provider: COMPANY,
    requester: { display_name: customer },
    category: 'plumber',
    date: '2026-12-10',
    preferred_window: 'morning',
    notes: null,
    cancelled_by: null,
    created_at: '2026-12-03T08:00:00Z',
    updated_at: '2026-12-03T08:00:00Z',
    ...extra,
  };
}

type OrgRec = Rec & { id: string; version: number; pending_change: Rec | null };

export class BusinessBackend extends FakeBackend {
  org: OrgRec = {
    id: BIZ.org,
    name: 'Sample Developments LLC',
    bio: 'Homes in Muscat since 2010.',
    about_us: null,
    contact_hours: { days: [{ day: 'sun', open: '08:00', close: '17:00' }] },
    address: { address_line: 'Way 2701, Building 12', wilayat_id: BIZ.bawshar, area_id: null },
    cr_number: '1234567',
    licence_number: 'LIC-2026',
    service_type: null,
    state: 'approved',
    version: 4,
    kind: 'development',
    verification: { state: 'approved' },
    pending_change: null,
    hq_location: { lat: 23.6, lng: 58.4 },
    logo_url: null,
    service_categories: [],
    service_area_wilayat_ids: [],
    erase_after: null,
  };
  /** The maintenance company of the mixed persona. */
  serviceOrg: OrgRec = {
    ...this.org,
    id: BIZ.serviceOrg,
    name: 'Sample Services LLC',
    kind: null,
    version: 9,
    bio: null,
    contact_hours: null,
    service_categories: ['pool'],
    service_area_wilayat_ids: [BIZ.seeb],
  };
  projects: Project[] = [
    project(BIZ.projectLive, 'Sample Seeb Villas'),
    project(BIZ.projectChange, 'Sample Bawshar Towers', {
      property_type: 'apartment',
      land_sqm: null,
      pending_change: { id: uuid(6101), state: 'pending', submitted_at: '2026-12-01T06:00:00Z', fields: ['area_sqm'] },
    }),
    project(BIZ.projectReview, 'Sample Qurum Offices', { property_type: 'office', bedrooms: null, bathrooms: null, land_sqm: null, verification_state: 'pending' }),
    project(BIZ.projectRefused, 'Sample Salalah Farms', { property_type: 'farmhouse', bedrooms: null, bathrooms: null, verification_state: 'rejected', rejection_reason: 'PHOTOS_MISMATCH' }),
  ];
  engagements: Item[] = [
    engagement(BIZ.engagementRequested, 'Sample Client One', 'requested', { note: 'We worked together on a villa in Seeb.' }),
    engagement(BIZ.engagementConfirmed, 'Sample Client Two', 'confirmed', { confirmed_at: '2026-11-20T08:00:00Z', review_until: '2027-01-19T08:00:00Z' }),
    engagement(BIZ.engagementExpired, 'Sample Client Three', 'expired', { expires_at: '2026-11-15T08:00:00Z' }),
  ];
  bookings: Item[] = [
    booking(BIZ.bookingRequested, 'Sample Customer One', 'requested', { notes: 'The kitchen tap is leaking.' }),
    booking(BIZ.bookingConfirmed, 'Sample Customer Two', 'confirmed', { category: 'ac', date: '2026-12-12', preferred_window: 'afternoon' }),
    booking(BIZ.bookingCompleted, 'Sample Customer Three', 'completed', { date: '2026-11-28' }),
    booking(BIZ.bookingCancelledMeanwhile, 'Sample Customer Four', 'requested', { date: '2026-12-15', preferred_window: 'evening' }),
  ];
  /** Answers given before the normal one, per "METHOD /path" with ids as {id}. */
  readonly queued = new Map<string, Answer[]>();
  readonly calls: BizCall[] = [];
  roleNotApproved = false;
  private serial = 0;

  constructor(origin: string, persona: Persona) {
    super(origin);
    this.meAnswers = [{ status: 200, body: meFor(persona) }];
    if (persona === 'provider') {
      Object.assign(this.org, { kind: null, name: 'Sample Maintenance LLC', service_categories: ['plumber', 'ac'], service_area_wilayat_ids: [BIZ.bawshar, BIZ.seeb] });
    }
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
      /^https:\/\/[^/]+\/api\/v1\/(organizations\/[0-9a-f-]{36}(\/logo)?|me\/(projects|engagements|bookings)(\/[0-9a-f-]{36})?|engagements\/[0-9a-f-]{36}|maintenance\/(bookings\/[0-9a-f-]{36}|categories)|reference\/locations)(\?.*)?$/,
      (route) => this.handle(route),
    );
  }

  private async handle(route: Route) {
    const request = route.request();
    if (request.method() === 'OPTIONS') return this.answer(route, 204, undefined);
    const url = new URL(request.url());
    const path = url.pathname.replace(/^\/api\/v1/, '');
    const method = request.method();
    const contentType = request.headers()['content-type'];
    const json = contentType?.includes('application/json') && request.postData() ? (JSON.parse(request.postData()!) as Rec) : undefined;
    this.calls.push({ method, path, query: url.search, body: json, contentType, idempotencyKey: request.headers()['idempotency-key'] });
    const ok = (data: unknown, status = 200) => this.answer(route, status, data);
    const fail = (status: number, code: string, message = code) => ok({ error: { ...apiError(status, code).body.error, message } }, status);
    const query = url.searchParams;
    const key = `${method} ${path.replace(ID, '{id}')}`;

    if (key === 'GET /reference/locations') return ok(LOCATIONS);
    if (key === 'GET /maintenance/categories') return ok(CATEGORIES);
    if (this.roleNotApproved) return fail(403, 'ROLE_NOT_APPROVED');
    const queued = this.queued.get(key)?.shift();
    if (queued) return queued.status === 0 ? route.abort('failed') : ok(queued.body, queued.status);
    const id = path.match(ID)?.[0];
    const page = <T>(items: T[]) => {
      const start = Number(query.get('cursor') ?? 0);
      const size = Number(query.get('limit') ?? 25);
      return ok({ items: items.slice(start, start + size), next_cursor: start + size < items.length ? String(start + size) : null });
    };

    switch (key) {
      case 'GET /organizations/{id}': {
        const org = this.orgOf(id);
        return org ? ok(org) : fail(404, 'NOT_FOUND');
      }
      case 'PATCH /organizations/{id}': {
        const org = this.orgOf(id);
        if (!org) return fail(404, 'NOT_FOUND');
        const body = json!;
        if (body.version !== org.version) return fail(409, 'VERSION_MISMATCH');
        const material = Object.keys(body).filter((field) => MATERIAL.includes(field));
        for (const field of ['bio', 'about_us', 'contact_hours']) if (field in body) org[field] = body[field];
        org.version++;
        if (material.length === 0) return ok(org);
        return ok({ pending_change_id: this.openChange(org, material), organization: org }, 202);
      }
      case 'POST /organizations/{id}/logo': {
        const org = this.orgOf(id);
        if (!org) return fail(404, 'NOT_FOUND');
        if (!request.headers()['idempotency-key'] || !contentType?.startsWith('multipart/form-data')) return fail(400, 'VALIDATION_FAILED');
        return ok({ pending_change_id: this.openChange(org, ['logo']), organization: org }, 202);
      }
      case 'GET /me/projects':
        return page(this.projects);
      case 'POST /me/projects': {
        if (!request.headers()['idempotency-key']) return fail(400, 'VALIDATION_FAILED');
        const body = json!;
        const created = project(uuid(6500 + ++this.serial), String(body.name), {
          ...body,
          location_names: { ...place(String(body.wilayat_id))!, area: null },
          verification_state: 'pending',
          version: 1,
        });
        delete created.wilayat_id;
        delete created.area_id;
        this.projects.unshift(created);
        return ok(created, 201);
      }
      case 'PATCH /me/projects/{id}': {
        const found = this.projects.find((candidate) => candidate.id === id);
        if (!found) return fail(404, 'NOT_FOUND');
        const body = json!;
        if (body.version !== found.version) return fail(409, 'VERSION_MISMATCH');
        if (found.verification_state === 'hidden' || found.pending_change?.state === 'pending') return fail(409, 'ILLEGAL_TRANSITION');
        const fields = Object.keys(body).filter((field) => field !== 'version');
        found.version++;
        if (found.verification_state === 'approved') found.pending_change = { id: uuid(6600 + ++this.serial), state: 'pending', submitted_at: '2026-12-05T08:00:00Z', fields };
        else Object.assign(found, Object.fromEntries(fields.map((field) => [field, body[field]])), { verification_state: 'pending' });
        return ok(found, 202);
      }
      case 'GET /me/engagements': {
        if (query.get('as') !== 'professional') return page([]);
        const state = query.get('state');
        return page(this.engagements.filter((item) => !state || item.state === state));
      }
      case 'PATCH /engagements/{id}': {
        const found = this.engagements.find((candidate) => candidate.id === id);
        if (!found) return fail(404, 'NOT_FOUND');
        const action = json!.action;
        if (found.state !== 'requested' || (action !== 'confirm' && action !== 'decline')) return fail(409, 'ILLEGAL_TRANSITION');
        found.state = action === 'confirm' ? 'confirmed' : 'declined';
        if (action === 'confirm') Object.assign(found, { confirmed_at: '2026-12-05T08:00:00Z', review_until: '2027-02-03T08:00:00Z' });
        return ok(found);
      }
      case 'GET /me/bookings': {
        if (query.get('as') !== 'provider') return page([]);
        const state = query.get('state');
        return page(this.bookings.filter((item) => !state || item.state === state));
      }
      case 'PATCH /maintenance/bookings/{id}': {
        const found = this.bookings.find((candidate) => candidate.id === id);
        if (!found) return fail(404, 'NOT_FOUND');
        const { action, amount_omr } = json as { action: string; amount_omr?: string };
        const next = ({ 'requested confirm': 'confirmed', 'requested decline': 'declined', 'confirmed complete': 'completed', 'confirmed cancel': 'cancelled' } as Record<string, string>)[
          `${found.state} ${action}`
        ];
        if (!next) return fail(409, 'ILLEGAL_TRANSITION');
        if (amount_omr !== undefined && (action !== 'complete' || !/^\d{1,9}\.\d{3}$/.test(amount_omr))) return fail(400, 'VALIDATION_FAILED');
        found.state = next;
        if (next === 'cancelled') found.cancelled_by = 'provider';
        return ok(found);
      }
      default:
        return fail(404, 'NOT_FOUND');
    }
  }

  private orgOf(id: string | undefined): OrgRec | null {
    return id === BIZ.org ? this.org : id === BIZ.serviceOrg ? this.serviceOrg : null;
  }

  private openChange(org: OrgRec, fields: string[]) {
    const known = (org.pending_change?.fields as string[] | undefined) ?? [];
    const changeId = uuid(7100 + ++this.serial);
    org.pending_change = { id: changeId, state: 'pending', submitted_at: '2026-12-05T08:00:00Z', fields: [...new Set([...known, ...fields])] };
    return changeId;
  }
}
