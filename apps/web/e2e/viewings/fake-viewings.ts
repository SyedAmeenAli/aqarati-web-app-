import type { BrowserContext, Route } from '@playwright/test';
import { apiError, FakeBackend } from '../session/fake-backend';
import { BROKER, FIRM, LISTING, PROVIDER } from '../public/servers';

// The contact and viewings part of the Aqarati API (POST /leads, the signed-in re-read of a listing, firm, provider
// or broker with its contact, availability, POST /properties/{id}/viewings, GET and PATCH /viewings/{id}), on top of
// the session stand-ins (../session/fake-backend.ts). The public pages themselves come from the fake renderer API,
// which never has a contact. Synthetic data only: the numbers are made up and never reach a server.

const uuid = (n: number) => `0192a1b2-c3d4-7e5f-8a6b-${String(n).padStart(12, '0')}`;

export const PHONES = {
  listing: '+96890000001',
  firm: '+96890000002',
  provider: '+96890000003',
  broker: '+96890000004',
  buyer: '+96890000101',
};

export const IDS = {
  slotMon9: uuid(7101),
  slotMon10: uuid(7102),
  slotWed: uuid(7103),
  slotNextWeek: uuid(7104),
  slotLate: uuid(7105),
  viewing: uuid(7201),
  viewingConfirmed: uuid(7202),
  viewingMine: uuid(7203),
  viewingEnded: uuid(7204),
  missing: uuid(7999),
};

const LOCATION = {
  governorate: { id: uuid(9101), name_en: 'Muscat', name_ar: 'مسقط' },
  wilayat: { id: uuid(9102), name_en: 'Bawshar', name_ar: 'بوشر' },
  area: null,
};

export type Call = {
  method: string;
  path: string;
  query: string;
  body: unknown;
  idempotencyKey: string | undefined;
  client: string | undefined;
  signedIn: boolean;
};
type Answer = { status: number; body: unknown };
type Slot = { slot_id: string; starts_at: string; ends_at: string; booked: boolean };
type Viewing = {
  id: string;
  version: number;
  state: string;
  my_role: 'host' | 'requester';
  property: { id: string; title: string; cover_image_url: null; location: typeof LOCATION };
  slot: { slot_id: string; starts_at: string; ends_at: string };
  cancel_reason: string | null;
  cancelled_by: string | null;
  other_party: { display_name: string; phone_e164: string | null };
  created_at: string;
  updated_at: string;
};

/** The tests' clock: Saturday 5 December 2026, 12:00 in Muscat (08:00 UTC). */
export const NOW = new Date('2026-12-05T08:00:00Z');

function viewing(id: string, state: string, role: 'host' | 'requester', slot: Slot, phone: string | null): Viewing {
  return {
    id,
    version: 2,
    state,
    my_role: role,
    property: { id: LISTING.id, title: 'Four-bedroom villa near the beach', cover_image_url: null, location: LOCATION },
    slot: { slot_id: slot.slot_id, starts_at: slot.starts_at, ends_at: slot.ends_at },
    cancel_reason: null,
    cancelled_by: null,
    other_party: { display_name: role === 'host' ? 'Sample Buyer' : 'Sample Lister', phone_e164: phone },
    created_at: '2026-12-04T08:00:00Z',
    updated_at: '2026-12-04T08:00:00Z',
  };
}

export class ViewingsBackend extends FakeBackend {
  readonly calls: Call[] = [];
  /** Answers given before the normal one, per "METHOD /path" with ids as {id}. */
  readonly queued = new Map<string, Answer[]>();
  /** Milliseconds before POST /leads is answered (a double click lands meanwhile). */
  leadDelayMs = 0;
  slots: Slot[] = [
    // Monday 7 December, 9:00 and 10:00 Muscat; Wednesday 9 December 18:30 Muscat.
    { slot_id: IDS.slotMon9, starts_at: '2026-12-07T05:00:00Z', ends_at: '2026-12-07T05:30:00Z', booked: false },
    { slot_id: IDS.slotMon10, starts_at: '2026-12-07T06:00:00Z', ends_at: '2026-12-07T06:30:00Z', booked: false },
    { slot_id: IDS.slotWed, starts_at: '2026-12-09T14:30:00Z', ends_at: '2026-12-09T15:00:00Z', booked: false },
    // Late on Saturday 12 December in Muscat (23:30): still this week in Muscat, the next day in UTC+5 and later.
    { slot_id: IDS.slotLate, starts_at: '2026-12-12T19:30:00Z', ends_at: '2026-12-12T20:00:00Z', booked: false },
    { slot_id: IDS.slotNextWeek, starts_at: '2026-12-14T05:00:00Z', ends_at: '2026-12-14T05:30:00Z', booked: false },
  ];
  viewings: Viewing[];

  constructor(origin: string) {
    super(origin);
    const booked: Slot = { slot_id: uuid(7110), starts_at: '2026-12-08T06:00:00Z', ends_at: '2026-12-08T06:30:00Z', booked: true };
    const past: Slot = { slot_id: uuid(7111), starts_at: '2026-12-04T06:00:00Z', ends_at: '2026-12-04T06:30:00Z', booked: true };
    this.viewings = [
      viewing(IDS.viewing, 'requested', 'host', booked, null),
      viewing(IDS.viewingConfirmed, 'confirmed', 'host', { ...booked, slot_id: uuid(7112) }, PHONES.buyer),
      viewing(IDS.viewingMine, 'requested', 'requester', { ...booked, slot_id: uuid(7113) }, null),
      viewing(IDS.viewingEnded, 'confirmed', 'host', past, PHONES.buyer),
    ];
  }

  queue(key: string, ...answers: Answer[]) {
    this.queued.set(key, [...(this.queued.get(key) ?? []), ...answers]);
  }

  callsTo(method: string, path: string | RegExp) {
    return this.calls.filter((call) => call.method === method && (typeof path === 'string' ? call.path === path : path.test(call.path)));
  }

  find(id: string) {
    return this.viewings.find((item) => item.id === id)!;
  }

  override async install(context: BrowserContext) {
    await super.install(context);
    await context.route(
      /^https:\/\/[^/]+\/api\/v1\/(leads|viewings\/[^/?]+|properties\/[0-9a-f-]{36}(\/(availability|viewings))?|professionals\/[0-9a-f-]{36}|maintenance\/providers\/[0-9a-f-]{36}|aqarati-brokers\/[0-9a-f-]{36})(\?.*)?$/,
      (route) => this.handle(route),
    );
  }

  private async handle(route: Route) {
    const request = route.request();
    if (request.method() === 'OPTIONS') return this.answer(route, 204, undefined);
    const url = new URL(request.url());
    const path = url.pathname.replace(/^\/api\/v1/, '');
    const method = request.method();
    const headers = request.headers();
    const body = request.postData() ? (JSON.parse(request.postData()!) as Record<string, unknown>) : undefined;
    const signedIn = /^Bearer \S+/.test(headers['authorization'] ?? '');
    this.calls.push({ method, path, query: url.search, body, idempotencyKey: headers['idempotency-key'], client: headers['x-client'], signedIn });
    const ok = (data: unknown, status = 200) => this.answer(route, status, data);
    const fail = (status: number, code: string, details: { field: string; code: string }[] = []) =>
      ok({ error: { ...apiError(status, code).body.error, details } }, status);

    const key = `${method} ${path.replace(/[0-9a-f-]{36}/g, '{id}')}`;
    const queued = this.queued.get(key)?.shift();
    if (queued) {
      if (key === 'POST /leads' && this.leadDelayMs) await new Promise((resolve) => setTimeout(resolve, this.leadDelayMs));
      return ok(queued.body, queued.status);
    }
    const query = url.searchParams;

    switch (key) {
      case 'POST /leads':
        if (!signedIn) return fail(401, 'UNAUTHENTICATED');
        if (this.leadDelayMs) await new Promise((resolve) => setTimeout(resolve, this.leadDelayMs));
        return ok({ recorded_at: '2026-12-05T08:00:00Z' }, 201);
      case 'GET /properties/{id}':
        if (path !== `/properties/${LISTING.id}`) return fail(404, 'NOT_FOUND');
        return ok({ id: LISTING.id, title: 'Four-bedroom villa near the beach', contact: signedIn ? { display_name: 'Sample Lister', phone_e164: PHONES.listing } : null });
      case 'GET /professionals/{id}':
        if (path !== `/professionals/${FIRM.id}`) return fail(404, 'NOT_FOUND');
        return ok({ id: FIRM.id, name: FIRM.name, contact: signedIn ? { display_name: FIRM.name, phone_e164: PHONES.firm } : null });
      case 'GET /maintenance/providers/{id}':
        if (path !== `/maintenance/providers/${PROVIDER.id}`) return fail(404, 'NOT_FOUND');
        return ok({ id: PROVIDER.id, name: PROVIDER.name, contact: signedIn ? { display_name: PROVIDER.name, phone_e164: PHONES.provider } : null });
      case 'GET /aqarati-brokers/{id}':
        if (path !== `/aqarati-brokers/${BROKER.id}`) return fail(404, 'NOT_FOUND');
        return ok({ broker_id: BROKER.id, display_name: BROKER.name, contact: signedIn ? { display_name: BROKER.name, phone_e164: PHONES.broker } : null });
      case 'GET /properties/{id}/availability': {
        const from = Date.parse(query.get('from') ?? '');
        const to = Date.parse(query.get('to') ?? '');
        if (Number.isNaN(from) || Number.isNaN(to) || to <= from || to - from > 31 * 86_400_000) return fail(400, 'VALIDATION_FAILED');
        const host = this.viewings.some((item) => item.my_role === 'host');
        const items = this.slots
          .filter((slot) => Date.parse(slot.starts_at) >= from && Date.parse(slot.starts_at) < to && !slot.booked)
          .sort((a, b) => a.starts_at.localeCompare(b.starts_at))
          .map(({ booked, ...slot }) => (host ? { ...slot, booked } : slot));
        return ok({ items });
      }
      case 'POST /properties/{id}/viewings': {
        const slot = this.slots.find((candidate) => candidate.slot_id === (body as { slot_id: string }).slot_id);
        if (!slot) return fail(404, 'NOT_FOUND');
        if (slot.booked) return fail(409, 'SLOT_TAKEN');
        slot.booked = true;
        const created = viewing(uuid(7300 + this.viewings.length), 'requested', 'requester', slot, null);
        this.viewings.push(created);
        return ok(created, 201);
      }
      case 'GET /viewings/{id}': {
        const found = this.viewings.find((item) => item.id === path.split('/').pop());
        return found ? ok(found) : fail(404, 'NOT_FOUND');
      }
      case 'PATCH /viewings/{id}': {
        const found = this.viewings.find((item) => item.id === path.split('/').pop());
        if (!found) return fail(404, 'NOT_FOUND');
        const { action, version, slot_id, reason } = body as { action: string; version: number; slot_id?: string; reason?: string };
        if (version !== found.version) return fail(409, 'VERSION_MISMATCH');
        const host = found.my_role === 'host';
        const next = (state: string, extra: Partial<Viewing> = {}) => {
          Object.assign(found, { state, version: found.version + 1, updated_at: '2026-12-05T08:00:00Z' }, extra);
          return ok(found);
        };
        if (action === 'cancel' && ['requested', 'confirmed'].includes(found.state)) return next('cancelled', { cancel_reason: reason ?? null, cancelled_by: found.my_role });
        if (!host) return fail(403, 'FORBIDDEN');
        if (action === 'confirm' && found.state === 'requested') return next('confirmed', { other_party: { ...found.other_party, phone_e164: PHONES.buyer } });
        if (action === 'decline' && found.state === 'requested') return next('declined', { cancel_reason: reason ?? null, cancelled_by: 'host' });
        if (action === 'complete' && found.state === 'confirmed') {
          return Date.parse(found.slot.ends_at) <= NOW.getTime() ? next('completed') : fail(409, 'ILLEGAL_TRANSITION', [{ field: 'action', code: 'SLOT_NOT_ENDED' }]);
        }
        if (action === 'reschedule' && found.state === 'confirmed') {
          const slot = this.slots.find((candidate) => candidate.slot_id === slot_id);
          if (!slot) return fail(404, 'NOT_FOUND');
          if (slot.booked) return fail(409, 'SLOT_TAKEN');
          slot.booked = true;
          return next('confirmed', { slot: { slot_id: slot.slot_id, starts_at: slot.starts_at, ends_at: slot.ends_at } });
        }
        return fail(409, 'ILLEGAL_TRANSITION', [{ field: 'action', code: `${found.state}:${action}:${found.my_role}` }]);
      }
      default:
        return fail(404, 'NOT_FOUND');
    }
  }
}
