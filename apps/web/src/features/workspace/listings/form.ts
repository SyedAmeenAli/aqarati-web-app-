// The listing form (W6), as the app's listing form (apps/mobile/lib/screens/workspace/listing_form/: the steps of
// listing_form_state.dart, the rules of listing_form_rules.dart, the change of listing_edit.dart, the answers of
// listing_form_controller.dart) and its taxonomy (apps/mobile/lib/models/property_taxonomy.dart). Pure: the page
// renders what these decide; the API checks everything again.
import { ApiError } from '../../../api/errors';
import type { components } from '../../../api/generated/openapi';
import { normaliseDigits } from '../../onboarding/digits';
import { parsePrice } from '../../properties/search';
import { pinOf, pinProblem } from '../profile/model';
import { applies, type Applies } from '../projects/model';

type Schemas = components['schemas'];
export type PropertyCreate = Schemas['PropertyCreate'];
export type PropertyUpdate = Schemas['PropertyUpdate'];
export type PropertyDetail = Schemas['PropertyDetail'];
export type ListingDocType = Schemas['ListingDocType'];
type Category = Schemas['PropertyCategory'];
type Deal = Schemas['ListingType'];
type PropertyType = Schemas['PropertyType'];

/** Markets, deals and the types each offers, in the API's order (an empty list: not offered). */
const TAXONOMY: Record<Category, Record<Deal, PropertyType[]>> = {
  residential: { buy: ['villa', 'apartment', 'land'], rent: ['villa', 'apartment'], invest: [] },
  commercial: { buy: ['office', 'shop', 'building', 'storage', 'land'], rent: ['office', 'shop', 'building'], invest: [] },
  agriculture: { buy: ['land', 'farmhouse'], rent: ['farmhouse'], invest: [] },
  industrial: { buy: ['land'], rent: [], invest: ['land'] },
};
export const CATEGORIES = Object.keys(TAXONOMY) as Category[];
const DEALS: Deal[] = ['buy', 'rent', 'invest'];

export function propertyTypesFor(category: string, deal: string): PropertyType[] {
  return Object.hasOwn(TAXONOMY, category) && DEALS.includes(deal as Deal) ? TAXONOMY[category as Category][deal as Deal] : [];
}

export function listingTypesFor(category: string): Deal[] {
  return DEALS.filter((deal) => propertyTypesFor(category, deal).length > 0);
}

export type Step = 'type' | 'details' | 'location' | 'deed' | 'documents' | 'identity' | 'fee' | 'review';

/** An agent's listing; an owner's Aqary e-Broker sale has the photo ID (first sale only) and the fee instead of the documents. */
export function stepsFor({ selling, needsPhotoId }: { selling: boolean; needsPhotoId: boolean }): Step[] {
  return selling
    ? ['type', 'details', 'location', 'deed', ...(needsPhotoId ? (['identity'] as const) : []), 'fee', 'review']
    : ['type', 'details', 'location', 'deed', 'documents', 'review'];
}

export type ListingValues = {
  listed_via: Schemas['ListedVia'];
  category: string;
  listing_type: string;
  property_type: string;
  title: string;
  description: string;
  price: string;
  area_sqm: string;
  land_sqm: string;
  beds: string;
  baths: string;
  governorate_id: string;
  wilayat_id: string;
  area_id: string;
  lat: string;
  lng: string;
  /** pin: the map pin; address: the lister cannot set one and types the address. */
  place_mode: 'pin' | 'address';
  address_text: string;
  /** As typed: memory only, never in a draft, cleared once sent. */
  title_deed_number: string;
  unit_ref: string;
  fee_accepted: boolean;
};

export const EMPTY_LISTING: ListingValues = {
  listed_via: 'agent',
  category: '',
  listing_type: '',
  property_type: '',
  title: '',
  description: '',
  price: '',
  area_sqm: '',
  land_sqm: '',
  beds: '',
  baths: '',
  governorate_id: '',
  wilayat_id: '',
  area_id: '',
  lat: '',
  lng: '',
  place_mode: 'pin',
  address_text: '',
  title_deed_number: '',
  unit_ref: '',
  fee_accepted: false,
};

export type AttributeField = 'area_sqm' | 'land_sqm' | 'beds' | 'baths';

/** The size and room fields a type takes (the API's attribute matrix), in form order; the others are not shown. */
export function attributeFields(type: string): { field: AttributeField; rule: Exclude<Applies, 'notApplicable'> }[] {
  const rules: [AttributeField, Applies][] = [
    ['area_sqm', applies(type, 'area_sqm')],
    ['land_sqm', applies(type, 'land_sqm')],
    ['beds', applies(type, 'bedrooms')],
    ['baths', applies(type, 'bathrooms')],
  ];
  return rules.filter(([, rule]) => rule !== 'notApplicable').map(([field, rule]) => ({ field, rule: rule as Exclude<Applies, 'notApplicable'> }));
}

/** A market, deal or type chosen: what the new choice does not offer is cleared, and the fields the type does not take. */
export function withChoice(values: ListingValues, choice: Partial<Pick<ListingValues, 'category' | 'listing_type' | 'property_type'>>): ListingValues {
  const next = { ...values, ...choice };
  if (!listingTypesFor(next.category).includes(next.listing_type as Deal)) next.listing_type = '';
  if (!propertyTypesFor(next.category, next.listing_type).includes(next.property_type as PropertyType)) next.property_type = '';
  if (next.property_type) {
    const kept = new Set(attributeFields(next.property_type).map(({ field }) => field));
    for (const field of ['area_sqm', 'land_sqm', 'beds', 'baths'] as const) if (!kept.has(field)) next[field] = '';
  }
  return next;
}

/** The fields a problem can be on: the values, the pin, and the documents of each step. */
export type Field = keyof ListingValues | 'pin' | 'documents' | 'deed_file' | 'photo_id';
export type Problem = 'missing' | 'tooShort' | 'tooLong' | 'invalid';
export type Problems = Partial<Record<Field, Problem>>;

export type StepContext = { editing: boolean; selling: boolean; needsPhotoId: boolean; documents: readonly ListingDocType[] };

const MAX_SIZE = 9_999_999;
const MAX_ROOMS = 20;

function length(text: string, min: number, max: number): Problem | undefined {
  const typed = [...text.trim()].length;
  return typed === 0 ? 'missing' : typed < min ? 'tooShort' : typed > max ? 'tooLong' : undefined;
}

function whole(text: string, min: number, max: number): number | null {
  const typed = normaliseDigits(text.trim());
  if (!/^\d{1,9}$/.test(typed)) return null;
  const value = Number(typed);
  return value >= min && value <= max ? value : null;
}

/** The deed number as the API reads it (no spaces, dashes or slashes; upper case): 6 to 20 letters and digits, or null. */
export function normalDeed(text: string): string | null {
  const plain = normaliseDigits(text).replace(/[\s\-/]/g, '').toUpperCase();
  return /^[A-Z0-9]{6,20}$/.test(plain) ? plain : null;
}

/** What the form's own rules find on one step (the API's rules, checked before sending). */
export function stepProblems(values: ListingValues, step: Step, context: StepContext): Problems {
  const found: Problems = {};
  const add = (field: Field, problem: Problem | null | undefined) => {
    if (problem) found[field] = problem;
  };
  switch (step) {
    case 'type':
      add('category', values.category ? null : 'missing');
      add('listing_type', values.listing_type ? null : 'missing');
      add('property_type', values.property_type ? null : 'missing');
      break;
    case 'details': {
      add('title', length(values.title, 5, 120));
      add('description', length(values.description, 1, 5000));
      add('price', values.price.trim() === '' ? 'missing' : parsePrice(values.price) === null ? 'invalid' : null);
      for (const { field, rule } of attributeFields(values.property_type)) {
        const typed = values[field];
        if (typed.trim() === '') add(field, rule === 'required' ? 'missing' : null);
        else add(field, whole(typed, field === 'beds' || field === 'baths' ? 0 : 1, field === 'beds' || field === 'baths' ? MAX_ROOMS : MAX_SIZE) === null ? 'invalid' : null);
      }
      break;
    }
    case 'location': {
      add('governorate_id', values.governorate_id ? null : 'missing');
      add('wilayat_id', values.wilayat_id ? null : 'missing');
      if (values.place_mode === 'address') add('address_text', length(values.address_text, 3, 200));
      else {
        const pin = pinProblem(values.lat, values.lng);
        add('pin', pin === 'outOfRange' ? 'invalid' : pin);
      }
      break;
    }
    case 'deed':
      // A change sends a deed number only when a new one is typed.
      add('title_deed_number', values.title_deed_number.trim() === '' ? (context.editing ? null : 'missing') : normalDeed(values.title_deed_number) ? null : 'invalid');
      add('unit_ref', values.unit_ref.trim() === '' ? null : length(values.unit_ref, 1, 40));
      if (context.selling) add('deed_file', context.documents.includes('title_deed') ? null : 'missing');
      break;
    case 'documents':
      if (!context.editing && !context.selling) add('documents', context.documents.length > 0 ? null : 'missing');
      break;
    case 'identity':
      if (context.selling && context.needsPhotoId) add('photo_id', context.documents.includes('photo_id') ? null : 'missing');
      break;
    case 'fee':
      if (context.selling) add('fee_accepted', values.fee_accepted ? null : 'missing');
      break;
    case 'review':
      break;
  }
  return found;
}

/** The first step before the review that needs work, or null when the listing is ready to send. */
export function firstIncomplete(values: ListingValues, context: StepContext): Step | null {
  for (const step of stepsFor(context)) {
    if (step !== 'review' && Object.keys(stepProblems(values, step, context)).length > 0) return step;
  }
  return null;
}

/** The numbers the type takes as integers, null for the rest. */
function attributes(values: ListingValues) {
  const taken = new Map(attributeFields(values.property_type).map(({ field }) => [field, field]));
  const number = (field: AttributeField) => (taken.has(field) ? whole(values[field], 0, MAX_SIZE) : null);
  return { area_sqm: number('area_sqm'), land_sqm: number('land_sqm'), beds: number('beds'), baths: number('baths') };
}

const place = (values: ListingValues) => (values.place_mode === 'address' ? { address_text: values.address_text.trim() } : { point: pinOf(values.lat, values.lng) });

/**
 * POST /properties: one of point and address_text; the fee acceptance only for a sale (the contract's default, false,
 * applies to every other listing, so it is left out, as the app does).
 */
export function createBody(values: ListingValues, documentIds: string[]): PropertyCreate {
  const unit = values.unit_ref.trim();
  const body: Omit<PropertyCreate, 'ebroker_fee_accepted'> & { ebroker_fee_accepted?: boolean } = {
    listed_via: values.listed_via,
    category: values.category as Category,
    listing_type: values.listing_type as Deal,
    property_type: values.property_type as PropertyType,
    title: values.title.trim(),
    description: values.description.trim(),
    price: parsePrice(values.price) ?? '',
    currency: 'OMR',
    governorate_id: values.governorate_id,
    wilayat_id: values.wilayat_id,
    area_id: values.area_id || null,
    ...place(values),
    ...attributes(values),
    title_deed_number: values.title_deed_number.trim(),
    unit_ref: unit === '' ? null : unit,
    document_ids: documentIds,
    ...(values.listed_via === 'ebroker' ? { ebroker_fee_accepted: values.fee_accepted } : {}),
  };
  return body as PropertyCreate;
}

/** The form's values of one of the caller's listings. The deed number is never returned: it stays empty. */
export function valuesOf(detail: PropertyDetail): ListingValues {
  const text = (value: number | null) => (value === null ? '' : String(value));
  // The app sends the raw map position: six decimals (about 10 cm) are what the pin field takes and the map sets.
  const degrees = (value: number) => String(Number(value.toFixed(6)));
  return {
    ...EMPTY_LISTING,
    listed_via: detail.listed_via,
    category: detail.category,
    listing_type: detail.listing_type,
    property_type: detail.property_type,
    title: detail.title,
    description: detail.description,
    price: detail.price,
    area_sqm: text(detail.area_sqm),
    land_sqm: text(detail.land_sqm),
    beds: text(detail.beds),
    baths: text(detail.baths),
    governorate_id: detail.location.governorate.id,
    wilayat_id: detail.location.wilayat.id,
    area_id: detail.location.area?.id ?? '',
    lat: degrees(detail.point.lat),
    lng: degrees(detail.point.lng),
    unit_ref: detail.owner_view?.unit_ref ?? '',
  };
}

/** Price and description apply at once on a live listing; every other field goes to review in a change set. */
export function goesLiveAtOnce(field: Field): boolean {
  return field === 'price' || field === 'description';
}

/** PATCH /properties/{id}: only the changed fields, with the version read; null when nothing changed. Category never changes. */
export function updateBody(original: ListingValues, now: ListingValues, version: number): PropertyUpdate | null {
  const before = attributes(original);
  const after = attributes(now);
  const update: Record<string, unknown> = { version };
  const set = (name: string, a: unknown, b: unknown) => {
    if (JSON.stringify(a) !== JSON.stringify(b)) update[name] = b;
  };
  set('listing_type', original.listing_type, now.listing_type);
  set('property_type', original.property_type, now.property_type);
  set('title', original.title.trim(), now.title.trim());
  set('description', original.description.trim(), now.description.trim());
  set('price', parsePrice(original.price), parsePrice(now.price));
  for (const field of ['area_sqm', 'land_sqm', 'beds', 'baths'] as const) set(field, before[field], after[field]);
  if (original.governorate_id !== now.governorate_id || original.wilayat_id !== now.wilayat_id || original.area_id !== now.area_id) {
    Object.assign(update, { governorate_id: now.governorate_id, wilayat_id: now.wilayat_id, area_id: now.area_id || null });
  }
  if (pinProblem(now.lat, now.lng) === null) set('point', pinOf(original.lat, original.lng), pinOf(now.lat, now.lng));
  if (now.title_deed_number.trim() !== '') update.title_deed_number = now.title_deed_number.trim();
  set('unit_ref', original.unit_ref.trim() || null, now.unit_ref.trim() || null);
  return Object.keys(update).length > 1 ? (update as PropertyUpdate) : null;
}

/** Choices made of several fields: a typed part keeps the whole choice. */
const GROUPS: readonly (readonly (keyof ListingValues)[])[] = [
  ['governorate_id', 'wilayat_id', 'area_id'],
  ['lat', 'lng'],
];

/** After the listing was read again: a field the lister changed keeps what was typed, every other takes the API's value. */
export function mergeValues(original: ListingValues, now: ListingValues, server: ListingValues): ListingValues {
  const merged: Record<string, unknown> = { ...server };
  for (const name of Object.keys(now) as (keyof ListingValues)[]) {
    const group = GROUPS.find((fields) => fields.includes(name)) ?? [name];
    if (group.some((field) => now[field] !== original[field])) merged[name] = now[name];
  }
  return merged as ListingValues;
}

// ---- the draft (src/platform/drafts.ts): field values only, never the deed number, the fee or a document ----

const DRAFTED = ['category', 'listing_type', 'property_type', 'title', 'description', 'price', 'area_sqm', 'land_sqm', 'beds', 'baths', 'governorate_id', 'wilayat_id', 'area_id', 'lat', 'lng', 'place_mode', 'address_text', 'unit_ref'] as const;

export function draftOf(values: ListingValues, step: Step): Record<string, string> {
  return { ...Object.fromEntries(DRAFTED.map((name) => [name, values[name]])), step };
}

/** Whether anything was chosen or typed: an untouched form leaves no draft. */
export function hasInput(values: ListingValues): boolean {
  return DRAFTED.some((name) => values[name] !== EMPTY_LISTING[name]) || values.title_deed_number !== '';
}

type Place = { id: string; wilayats?: { id: string; areas?: { id: string }[] }[] };

/**
 * A draft's values, kept only as far as today's taxonomy and places allow, and the step to reopen on: never past the
 * first step that needs work (the deed number and the documents are never in a draft).
 */
export function restoredValues(saved: Record<string, unknown>, tree: readonly Place[] | null): { values: ListingValues; step: Step } {
  const text = (name: string) => (typeof saved[name] === 'string' ? (saved[name] as string) : '');
  let values: ListingValues = { ...EMPTY_LISTING };
  for (const name of DRAFTED) if (name !== 'place_mode') (values as Record<string, unknown>)[name] = text(name);
  values.place_mode = text('place_mode') === 'address' ? 'address' : 'pin';
  values = withChoice(values, {});
  if (tree) {
    const governorate = tree.find((item) => item.id === values.governorate_id);
    const wilayat = governorate?.wilayats?.find((item) => item.id === values.wilayat_id);
    if (!governorate) values = { ...values, governorate_id: '', wilayat_id: '', area_id: '' };
    else if (!wilayat) values = { ...values, wilayat_id: '', area_id: '' };
    else if (values.area_id && !wilayat.areas?.some((item) => item.id === values.area_id)) values = { ...values, area_id: '' };
  }
  const steps = stepsFor({ selling: false, needsPhotoId: false });
  const context = { editing: false, selling: false, needsPhotoId: false, documents: [] };
  const savedAt = steps.indexOf(text('step') as Step);
  const limit = steps.indexOf(firstIncomplete(values, context) ?? 'documents');
  return { values, step: steps[Math.min(Math.max(savedAt, 0), limit)]! };
}

// ---- answers of the API ----

export type FieldRefusal = 'duplicate' | 'invalidDeed' | 'invalid' | 'documentGone';
export type SendProblem =
  | { kind: 'fields'; fields: Partial<Record<Field, FieldRefusal>> }
  | { kind: 'roleNotApproved' | 'rateLimited' | 'ownerReviewPending' | 'changeSetOpen' | 'notEditable' | 'stale' | 'network' | 'generic' };

/** The API's body fields as the form's fields (a nested path belongs to its top-level field). */
const FIELDS: Record<string, Field> = {
  category: 'category',
  listing_type: 'listing_type',
  property_type: 'property_type',
  title: 'title',
  description: 'description',
  price: 'price',
  currency: 'price',
  area_sqm: 'area_sqm',
  land_sqm: 'land_sqm',
  beds: 'beds',
  baths: 'baths',
  governorate_id: 'governorate_id',
  wilayat_id: 'wilayat_id',
  area_id: 'wilayat_id',
  point: 'pin',
  address_text: 'address_text',
  title_deed_number: 'title_deed_number',
  unit_ref: 'unit_ref',
  document_ids: 'documents',
  ebroker_fee_accepted: 'fee_accepted',
};

/** Only an unknown outcome (no answer, a 5xx, the same request still running) keeps the Idempotency-Key. */
export function keepsIntent(error: unknown): boolean {
  return !(error instanceof ApiError) || error.kind !== 'response' || error.status >= 500 || error.code === 'IDEMPOTENCY_IN_PROGRESS';
}

/** editing: a change of an existing listing, where NOT_FOUND is the listing itself, not a document. */
export function sendProblemOf(error: unknown, { editing = false }: { editing?: boolean } = {}): SendProblem {
  if (!(error instanceof ApiError) || error.kind !== 'response') return { kind: 'network' };
  const has = (code: string) => error.details.some((detail) => detail.code === code);
  switch (error.code) {
    case 'DUPLICATE_LISTING':
      return { kind: 'fields', fields: { title_deed_number: 'duplicate' } };
    case 'NOT_FOUND':
      if (editing) return { kind: 'notEditable' };
      // An unlinked document is deleted 24 hours after its upload.
      return { kind: 'fields', fields: { documents: 'documentGone' } };
    case 'ROLE_NOT_APPROVED':
      return { kind: 'roleNotApproved' };
    case 'RATE_LIMITED':
      return { kind: 'rateLimited' };
    case 'VERSION_MISMATCH':
      return { kind: 'stale' };
    case 'IDEMPOTENCY_IN_PROGRESS':
      return { kind: 'network' };
    case 'ILLEGAL_TRANSITION':
      return { kind: has('OWNER_REVIEW_PENDING') ? 'ownerReviewPending' : has('CHANGE_SET_OPEN') ? 'changeSetOpen' : 'notEditable' };
    case 'VALIDATION_FAILED': {
      const fields: Partial<Record<Field, FieldRefusal>> = {};
      for (const detail of error.details) {
        const name = detail.field.replace(/^body\./, '').split(/[.[]/)[0]!;
        const field = Object.hasOwn(FIELDS, name) ? FIELDS[name] : undefined;
        if (field) fields[field] = field === 'title_deed_number' && detail.code === 'INVALID_DEED_NUMBER' ? 'invalidDeed' : 'invalid';
      }
      return Object.keys(fields).length > 0 ? { kind: 'fields', fields } : { kind: 'generic' };
    }
    default:
      return { kind: 'generic' };
  }
}

/** The step a field is on. */
export function stepOf(field: Field): Step {
  switch (field) {
    case 'listed_via':
    case 'category':
    case 'listing_type':
    case 'property_type':
      return 'type';
    case 'governorate_id':
    case 'wilayat_id':
    case 'area_id':
    case 'lat':
    case 'lng':
    case 'pin':
    case 'place_mode':
    case 'address_text':
      return 'location';
    case 'title_deed_number':
    case 'unit_ref':
    case 'deed_file':
      return 'deed';
    case 'documents':
      return 'documents';
    case 'photo_id':
      return 'identity';
    case 'fee_accepted':
      return 'fee';
    default:
      return 'details';
  }
}
