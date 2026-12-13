import type { BrowserContext, Route } from '@playwright/test';
import { apiError } from '../session/fake-backend';
import { IDS, WorkspaceBackend } from './fake-workspace';

// The listing form part of the Aqarati API (POST /properties, PATCH /properties/{id}, POST /documents/listing and the
// reference places), on top of the listings workspace stand-ins (fake-workspace.ts). Synthetic data only.

const uuid = (n: number) => `0192a1b2-c3d4-7e5f-8a6b-${String(n).padStart(12, '0')}`;

export const PLACES = {
  muscat: uuid(9101),
  bawshar: uuid(9102),
  khuwair: uuid(9103),
  seeb: uuid(9104),
  dhofar: uuid(9105),
  salalah: uuid(9106),
  created: uuid(8601),
};

const LOCATIONS = {
  governorates: [
    {
      id: PLACES.muscat,
      name_en: 'Muscat',
      name_ar: 'مسقط',
      wilayats: [
        { id: PLACES.bawshar, name_en: 'Bawshar', name_ar: 'بوشر', areas: [{ id: PLACES.khuwair, name_en: 'Al Khuwair', name_ar: 'الخوير' }] },
        { id: PLACES.seeb, name_en: 'Seeb', name_ar: 'السيب', areas: [] },
      ],
    },
    { id: PLACES.dhofar, name_en: 'Dhofar', name_ar: 'ظفار', wilayats: [{ id: PLACES.salalah, name_en: 'Salalah', name_ar: 'صلالة', areas: [] }] },
  ],
};

/** status 0: no answer at all (the connection fails). */
type Answer = { status: number; body?: unknown };
export type FormCall = { method: string; path: string; body: unknown; contentType: string | undefined; idempotencyKey: string | undefined };

const MATERIAL = ['listing_type', 'property_type', 'title', 'governorate_id', 'wilayat_id', 'area_id', 'point', 'area_sqm', 'land_sqm', 'beds', 'baths', 'title_deed_number', 'unit_ref'];

export class ListingFormBackend extends WorkspaceBackend {
  readonly formCalls: FormCall[] = [];
  readonly formQueue = new Map<string, Answer[]>();
  private docSerial = 0;

  formAnswer(key: 'POST /properties' | 'PATCH /properties/{id}' | 'POST /documents/listing', ...answers: Answer[]) {
    this.formQueue.set(key, [...(this.formQueue.get(key) ?? []), ...answers]);
  }

  formCallsTo(method: string, path: string) {
    return this.formCalls.filter((call) => call.method === method && call.path === path);
  }

  override async install(context: BrowserContext) {
    await super.install(context);
    await context.route(/^https:\/\/[^/]+\/api\/v1\/(properties|properties\/[0-9a-f-]{36}|documents\/listing|reference\/locations)(\?.*)?$/, (route) => this.form(route));
  }

  private async form(route: Route) {
    const request = route.request();
    const method = request.method();
    if (method === 'OPTIONS') return this.answer(route, 204, undefined);
    const path = new URL(request.url()).pathname.replace(/^\/api\/v1/, '');
    const key = `${method} ${path.replace(/[0-9a-f-]{36}/, '{id}')}`;
    // The listing itself (GET /properties/{id}) is the workspace stand-in's.
    if (key === 'GET /properties/{id}') return route.fallback();
    if (key === 'GET /reference/locations') return this.answer(route, 200, LOCATIONS);
    const contentType = request.headers()['content-type'];
    const body = contentType?.startsWith('application/json') ? (JSON.parse(request.postData() ?? 'null') as Record<string, unknown>) : undefined;
    this.formCalls.push({ method, path, body, contentType, idempotencyKey: request.headers()['idempotency-key'] });
    const queued = this.formQueue.get(key)?.shift();
    if (queued) return queued.status === 0 ? route.abort('connectionfailed') : this.answer(route, queued.status, queued.body);

    switch (key) {
      case 'POST /documents/listing': {
        const docType = /name="doc_type"\r\n\r\n([a-z_]+)/.exec(request.postDataBuffer()?.toString('latin1') ?? '')?.[1] ?? 'title_deed';
        return this.answer(route, 201, {
          id: uuid(8700 + ++this.docSerial),
          doc_type: docType,
          state: 'uploaded',
          content_type: 'application/pdf',
          size_bytes: 2048,
          uploaded_at: '2026-12-05T08:00:00Z',
          property_id: null,
          rejection_reason_code: null,
        });
      }
      case 'POST /properties':
        return this.answer(route, 201, { id: PLACES.created, verification_state: 'pending' });
      case 'PATCH /properties/{id}': {
        const listing = this.listings.find((item) => item.id === path.split('/')[2]);
        if (!listing) return this.answer(route, 404, apiError(404, 'NOT_FOUND').body);
        const view = listing.owner_view;
        const change = body as Record<string, unknown>;
        if (change.version !== view.version) return this.answer(route, 409, apiError(409, 'VERSION_MISMATCH').body);
        const material = Object.keys(change).filter((name) => MATERIAL.includes(name));
        // Price and description apply at once; material fields open a change set and the live values stay.
        if (change.price) listing.price = change.price;
        if (change.description) listing.description = change.description;
        view.version++;
        if (material.length > 0 && view.verification_state === 'approved') {
          view.pending_change = { id: uuid(8650), state: 'pending', submitted_at: '2026-12-05T08:00:00Z' };
          return this.answer(route, 202, { change_set_id: uuid(8650), state: 'pending' });
        }
        return this.answer(route, 200, { ...listing, description: listing.description ?? 'A synthetic listing for the workspace tests.', images: [], contact: null, slug: 'sample' });
      }
      default:
        return this.answer(route, 404, apiError(404, 'NOT_FOUND').body);
    }
  }
}

export { IDS };
