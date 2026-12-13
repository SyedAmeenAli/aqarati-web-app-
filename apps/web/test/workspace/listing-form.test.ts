import { readFileSync } from 'node:fs';
import { describe, expect, it } from 'vitest';
import { ApiError } from '../../src/api/errors';
import type { components } from '../../src/api/generated/openapi';
import { draftValues, isDeniedField } from '../../src/platform/drafts';
import {
  attributeFields,
  createBody,
  draftOf,
  EMPTY_LISTING,
  firstIncomplete,
  goesLiveAtOnce,
  hasInput,
  keepsIntent,
  listingTypesFor,
  mergeValues,
  propertyTypesFor,
  restoredValues,
  sendProblemOf,
  stepProblems,
  stepsFor,
  updateBody,
  valuesOf,
  withChoice,
  type ListingValues,
} from '../../src/features/workspace/listings/form';
import { viasOf } from '../../src/features/workspace/listings/model';

type Detail = components['schemas']['PropertyDetail'];
const example = <T>(name: string) => JSON.parse(readFileSync(new URL(`../../../api/openapi/examples/${name}`, import.meta.url), 'utf8')) as T;

const G = '0192a1b2-c3d4-7e5f-8a6b-000000000010';
const W = '0192a1b2-c3d4-7e5f-8a6b-000000000020';
const A = '0192a1b2-c3d4-7e5f-8a6b-000000000021';
const DOC = '0192f3a1-7b2c-7d4e-9f10-000000000301';

/** A complete villa for sale, as typed. */
const villa = (change: Partial<ListingValues> = {}): ListingValues => ({
  ...EMPTY_LISTING,
  listed_via: 'agent',
  category: 'residential',
  listing_type: 'buy',
  property_type: 'villa',
  title: 'Three-bedroom villa near the beach',
  description: 'Family villa with a majlis.',
  price: '132500.5',
  area_sqm: '310',
  land_sqm: '450',
  beds: '3',
  baths: '4',
  governorate_id: G,
  wilayat_id: W,
  area_id: A,
  lat: '23.6012',
  lng: '58.3951',
  title_deed_number: '123/45-678 A',
  ...change,
});

describe('taxonomy (the app\'s property_taxonomy.dart)', () => {
  it('offers the deals and types of each market', () => {
    expect(listingTypesFor('residential')).toEqual(['buy', 'rent']);
    expect(listingTypesFor('industrial')).toEqual(['buy', 'invest']);
    expect(propertyTypesFor('residential', 'rent')).toEqual(['villa', 'apartment']);
    expect(propertyTypesFor('commercial', 'buy')).toEqual(['office', 'shop', 'building', 'storage', 'land']);
    expect(propertyTypesFor('agriculture', 'rent')).toEqual(['farmhouse']);
    expect(propertyTypesFor('residential', 'invest')).toEqual([]);
    expect(propertyTypesFor('nope', 'buy')).toEqual([]);
  });

  it('clears a deal and a type the new market does not offer', () => {
    const chosen = villa({ listing_type: 'rent', property_type: 'villa' });
    expect(withChoice(chosen, { category: 'industrial' })).toMatchObject({ category: 'industrial', listing_type: '', property_type: '' });
    expect(withChoice(chosen, { category: 'commercial' })).toMatchObject({ listing_type: 'rent', property_type: '' });
    expect(withChoice(villa(), { listing_type: 'rent' })).toMatchObject({ listing_type: 'rent', property_type: 'villa' });
  });
});

describe('attribute matrix: only the fields the type takes are shown', () => {
  const shown = (type: string) => attributeFields(type).map(({ field, rule }) => `${field}:${rule}`);

  it('matches the app for every type', () => {
    expect(shown('villa')).toEqual(['area_sqm:required', 'land_sqm:optional', 'beds:required', 'baths:required']);
    expect(shown('apartment')).toEqual(['area_sqm:required', 'beds:required', 'baths:required']);
    expect(shown('land')).toEqual(['land_sqm:required']);
    expect(shown('office')).toEqual(['area_sqm:required']);
    expect(shown('shop')).toEqual(['area_sqm:required']);
    expect(shown('building')).toEqual(['area_sqm:required', 'land_sqm:optional']);
    expect(shown('storage')).toEqual(['area_sqm:required', 'land_sqm:optional']);
    expect(shown('farmhouse')).toEqual(['area_sqm:required', 'land_sqm:required']);
    expect(shown('')).toEqual([]);
    expect(shown('castle')).toEqual([]);
  });

  it('agrees with the contract examples', () => {
    const created = example<components['schemas']['PropertyCreate']>('create-property-request.json');
    const fields = attributeFields(created.property_type).map(({ field }) => field);
    for (const field of ['area_sqm', 'land_sqm', 'beds', 'baths'] as const) expect(fields.includes(field), field).toBe(created[field] !== null && created[field] !== undefined);
    const owner = example<Detail>('get-property-owner-200.json');
    const ownerFields = attributeFields(owner.property_type).map(({ field }) => field);
    for (const field of ['area_sqm', 'land_sqm', 'beds', 'baths'] as const) expect(ownerFields.includes(field), field).toBe(owner[field] !== null);
  });

  it('drops what was typed in a field the new type does not take, so it is never sent', () => {
    const land = withChoice(villa(), { property_type: 'land' });
    expect(land).toMatchObject({ area_sqm: '', beds: '', baths: '', land_sqm: '450' });
    const body = createBody(villa({ property_type: 'land', category: 'residential' }), [DOC]);
    expect(body).toMatchObject({ area_sqm: null, beds: null, baths: null, land_sqm: 450 });
  });
});

describe('steps and checks (the app\'s listing_form_state.dart)', () => {
  it('has the app\'s steps', () => {
    expect(stepsFor({ selling: false, needsPhotoId: false })).toEqual(['type', 'details', 'location', 'deed', 'documents', 'review']);
    expect(stepsFor({ selling: true, needsPhotoId: true })).toEqual(['type', 'details', 'location', 'deed', 'identity', 'fee', 'review']);
    expect(stepsFor({ selling: true, needsPhotoId: false })).toEqual(['type', 'details', 'location', 'deed', 'fee', 'review']);
  });

  const ctx = { editing: false, selling: false, needsPhotoId: false, documents: ['owner_authorisation' as const] };

  it('checks each step', () => {
    expect(stepProblems(EMPTY_LISTING, 'type', ctx)).toEqual({ category: 'missing', listing_type: 'missing', property_type: 'missing' });
    expect(stepProblems(villa({ title: 'Flat', description: ' ', price: '0' }), 'details', ctx)).toEqual({ title: 'tooShort', description: 'missing', price: 'invalid' });
    expect(stepProblems(villa({ beds: '21', area_sqm: '', land_sqm: '' }), 'details', ctx)).toEqual({ beds: 'invalid', area_sqm: 'missing' });
    expect(stepProblems(villa({ lat: '', lng: '' }), 'location', ctx)).toEqual({ pin: 'missing' });
    expect(stepProblems(villa({ lat: '', lng: '', place_mode: 'address', address_text: 'ab' }), 'location', ctx)).toEqual({ address_text: 'tooShort' });
    expect(stepProblems(villa({ lat: '40', lng: '58' }), 'location', ctx)).toEqual({ pin: 'invalid' });
    expect(stepProblems(villa({ title_deed_number: '12-3' }), 'deed', ctx)).toEqual({ title_deed_number: 'invalid' });
    expect(stepProblems(villa({ title_deed_number: '' }), 'deed', { ...ctx, editing: true })).toEqual({});
    expect(stepProblems(villa(), 'documents', { ...ctx, documents: [] })).toEqual({ documents: 'missing' });
    expect(firstIncomplete(villa(), ctx)).toBeNull();
    expect(firstIncomplete(villa({ wilayat_id: '' }), ctx)).toBe('location');
  });

  it('reads prices in both digit sets with up to three decimals', () => {
    expect(createBody(villa({ price: '١٣٢٥٠٠٫٥' }), [DOC]).price).toBe('132500.500');
    expect(createBody(villa({ price: '450.25' }), [DOC]).price).toBe('450.250');
    expect(stepProblems(villa({ price: '1.2345' }), 'details', ctx)).toEqual({ price: 'invalid' });
    expect(stepProblems(villa({ beds: '٣' }), 'details', ctx)).toEqual({});
  });

  it('sends a sale\'s fee acceptance and needs it', () => {
    const sale = { ...ctx, selling: true, documents: ['title_deed' as const] };
    expect(stepProblems(villa({ listed_via: 'ebroker' }), 'fee', sale)).toEqual({ fee_accepted: 'missing' });
    expect(stepProblems(villa({ listed_via: 'ebroker' }), 'deed', { ...sale, documents: [] })).toEqual({ deed_file: 'missing' });
    expect(stepProblems(villa({ listed_via: 'ebroker' }), 'identity', { ...sale, needsPhotoId: true })).toEqual({ photo_id: 'missing' });
    expect(createBody(villa({ listed_via: 'ebroker', fee_accepted: true }), [DOC]).ebroker_fee_accepted).toBe(true);
    expect(createBody(villa(), [DOC])).not.toHaveProperty('ebroker_fee_accepted');
  });
});

describe('the request', () => {
  it('builds PropertyCreate as the contract example', () => {
    const body = createBody(villa(), [DOC]);
    expect(body).toEqual({
      listed_via: 'agent',
      category: 'residential',
      listing_type: 'buy',
      property_type: 'villa',
      title: 'Three-bedroom villa near the beach',
      description: 'Family villa with a majlis.',
      price: '132500.500',
      currency: 'OMR',
      governorate_id: G,
      wilayat_id: W,
      area_id: A,
      point: { lat: 23.6012, lng: 58.3951 },
      area_sqm: 310,
      land_sqm: 450,
      beds: 3,
      baths: 4,
      title_deed_number: '123/45-678 A',
      unit_ref: null,
      document_ids: [DOC],
    });
  });

  it('sends a typed address instead of the pin, never both', () => {
    const body = createBody(villa({ place_mode: 'address', address_text: ' Way 1234, Al Khuwair ' }), [DOC]);
    expect(body.address_text).toBe('Way 1234, Al Khuwair');
    expect(body).not.toHaveProperty('point');
  });
});

describe('a change of an existing listing (change set)', () => {
  const detail = example<Detail>('get-property-owner-200.json');
  const live: Detail = { ...detail, owner_view: { ...detail.owner_view!, verification_state: 'approved', version: 7, unit_ref: 'Flat 12' } };

  it('reads the listing without its deed number', () => {
    const values = valuesOf(live);
    expect(values).toMatchObject({ property_type: 'apartment', price: '450.000', beds: '2', land_sqm: '', unit_ref: 'Flat 12', title_deed_number: '', area_id: A });
  });

  it('sends only what changed, with the version read', () => {
    const original = valuesOf(live);
    expect(updateBody(original, original, 7)).toBeNull();
    expect(updateBody(original, { ...original, title: 'Two-bedroom flat with a sea view', price: '٤٦٠' }, 7)).toEqual({ version: 7, title: 'Two-bedroom flat with a sea view', price: '460.000' });
    expect(updateBody(original, { ...original, title_deed_number: 'AB123456' }, 7)).toEqual({ version: 7, title_deed_number: 'AB123456' });
    expect(updateBody(original, { ...original, area_id: '' }, 7)).toEqual({ version: 7, governorate_id: G, wilayat_id: W, area_id: null });
    expect(updateBody(original, { ...original, unit_ref: '' }, 7)).toEqual({ version: 7, unit_ref: null });
  });

  it('after the listing was read again, keeps what was typed and takes the rest from the API', () => {
    const original = valuesOf(live);
    const server = { ...original, title: 'Changed on another device', beds: '3', area_id: '', wilayat_id: 'other' };
    const typed = { ...original, beds: '4', title_deed_number: 'AB123456' };
    expect(mergeValues(original, typed, server)).toEqual({ ...server, beds: '4', title_deed_number: 'AB123456' });
    // A place and a pin are one choice each: a typed part keeps the whole choice.
    expect(mergeValues(original, { ...original, area_id: 'typed' }, server)).toMatchObject({ wilayat_id: original.wilayat_id, area_id: 'typed' });
    expect(mergeValues(original, { ...original, lat: '23.7' }, { ...server, lat: '24', lng: '57' })).toMatchObject({ lat: '23.7', lng: original.lng });
  });

  it('says which fields go live at once and which go to review', () => {
    expect(goesLiveAtOnce('price')).toBe(true);
    expect(goesLiveAtOnce('description')).toBe(true);
    expect(goesLiveAtOnce('title')).toBe(false);
    expect(goesLiveAtOnce('beds')).toBe(false);
  });
});

describe('the draft of this form (src/platform/drafts.ts)', () => {
  it('never holds the deed number, the fee acceptance or a document', () => {
    const draft = draftOf(villa({ fee_accepted: true }), 'deed');
    expect(draft).not.toHaveProperty('title_deed_number');
    expect(draft).not.toHaveProperty('fee_accepted');
    expect(Object.keys(draft).some((name) => /deed|document|file/.test(name))).toBe(false);
    expect(isDeniedField('title_deed_number')).toBe(true);
  });

  it('is empty until something is chosen or typed (an untouched form leaves no draft)', () => {
    expect(hasInput(EMPTY_LISTING)).toBe(false);
    expect(hasInput({ ...EMPTY_LISTING, listed_via: 'aqarati_broker' })).toBe(false);
    expect(hasInput({ ...EMPTY_LISTING, category: 'residential' })).toBe(true);
    expect(hasInput({ ...EMPTY_LISTING, title: 'a' })).toBe(true);
  });

  it('uses only names the store keeps (nothing typed is dropped silently)', () => {
    const draft = draftOf(villa({ place_mode: 'address', address_text: 'Way 1234' }), 'location');
    expect(draftValues(draft)).toEqual(draft);
    expect(draft).toMatchObject({ title: 'Three-bedroom villa near the beach', place_mode: 'address', address_text: 'Way 1234', step: 'location' });
  });

  it('restores only what today\'s taxonomy and places allow', () => {
    const tree = [{ id: G, name_en: 'Muscat', name_ar: 'مسقط', wilayats: [{ id: W, name_en: 'Bawshar', name_ar: 'بوشر', areas: [{ id: A, name_en: 'Al Khuwair', name_ar: 'الخوير' }] }] }];
    const saved = draftOf(villa(), 'review');
    expect(restoredValues(saved, tree).values).toMatchObject({ property_type: 'villa', wilayat_id: W, title_deed_number: '' });
    // A draft never reopens past a step that needs work: the deed number is never kept.
    expect(restoredValues(saved, tree).step).toBe('deed');
    expect(restoredValues({ ...saved, property_type: 'farmhouse' }, tree).values.property_type).toBe('');
    expect(restoredValues({ ...saved, wilayat_id: 'gone' }, tree).values).toMatchObject({ governorate_id: G, wilayat_id: '', area_id: '' });
    expect(restoredValues({ ...saved, title_deed_number: 'AB123456' }, tree).values.title_deed_number).toBe('');
  });
});

describe('answers of the API', () => {
  const refusal = (status: number, code: string, details: { field: string; code: string }[] = []) => new ApiError('response', status, code as never, code, 'req-1', details);

  it('puts DUPLICATE_LISTING on the deed', () => {
    expect(sendProblemOf(refusal(409, 'DUPLICATE_LISTING'))).toEqual({ kind: 'fields', fields: { title_deed_number: 'duplicate' } });
  });

  it('puts VALIDATION_FAILED details on their fields', () => {
    expect(
      sendProblemOf(
        refusal(400, 'VALIDATION_FAILED', [
          { field: 'body.title_deed_number', code: 'INVALID_DEED_NUMBER' },
          { field: 'body.point.lat', code: 'OUT_OF_RANGE' },
          { field: 'body.ebroker_fee_accepted', code: 'FEE_NOT_ACCEPTED' },
          { field: 'body.document_ids', code: 'DOCUMENTS_INCOMPLETE' },
          { field: 'body.unknown_thing', code: 'X' },
        ]),
      ),
    ).toEqual({ kind: 'fields', fields: { title_deed_number: 'invalidDeed', pin: 'invalid', fee_accepted: 'invalid', documents: 'invalid' } });
    expect(sendProblemOf(refusal(400, 'VALIDATION_FAILED', [{ field: 'body.x', code: 'X' }]))).toEqual({ kind: 'generic' });
  });

  it('names the other answers', () => {
    expect(sendProblemOf(refusal(404, 'NOT_FOUND'))).toEqual({ kind: 'fields', fields: { documents: 'documentGone' } });
    expect(sendProblemOf(refusal(403, 'ROLE_NOT_APPROVED'))).toEqual({ kind: 'roleNotApproved' });
    expect(sendProblemOf(refusal(429, 'RATE_LIMITED'))).toEqual({ kind: 'rateLimited' });
    expect(sendProblemOf(refusal(409, 'ILLEGAL_TRANSITION', [{ field: 'state', code: 'OWNER_REVIEW_PENDING' }]))).toEqual({ kind: 'ownerReviewPending' });
    expect(sendProblemOf(refusal(409, 'ILLEGAL_TRANSITION', [{ field: 'state', code: 'CHANGE_SET_OPEN' }]))).toEqual({ kind: 'changeSetOpen' });
    expect(sendProblemOf(refusal(409, 'ILLEGAL_TRANSITION', [{ field: 'state', code: 'LISTING_NOT_EDITABLE' }]))).toEqual({ kind: 'notEditable' });
    expect(sendProblemOf(refusal(409, 'VERSION_MISMATCH'))).toEqual({ kind: 'stale' });
    expect(sendProblemOf(refusal(409, 'IDEMPOTENCY_IN_PROGRESS'))).toEqual({ kind: 'network' });
    expect(sendProblemOf(new ApiError('network', 0))).toEqual({ kind: 'network' });
    expect(sendProblemOf(refusal(500, 'INTERNAL'))).toEqual({ kind: 'generic' });
  });

  it('a change of a listing that is gone is not about its documents', () => {
    expect(sendProblemOf(refusal(404, 'NOT_FOUND'), { editing: true })).toEqual({ kind: 'notEditable' });
  });

  it('keeps the Idempotency-Key only while the outcome is unknown', () => {
    expect(keepsIntent(new ApiError('network', 0))).toBe(true);
    expect(keepsIntent(new ApiError('timeout', 0))).toBe(true);
    expect(keepsIntent(refusal(503, 'DEPENDENCY_UNAVAILABLE'))).toBe(true);
    expect(keepsIntent(refusal(409, 'IDEMPOTENCY_IN_PROGRESS'))).toBe(true);
    expect(keepsIntent(refusal(409, 'DUPLICATE_LISTING'))).toBe(false);
    expect(keepsIntent(refusal(400, 'VALIDATION_FAILED'))).toBe(false);
    expect(keepsIntent(refusal(429, 'RATE_LIMITED'))).toBe(false);
  });
});

describe('viasOf: who may list from the workspace', () => {
  const grant = (role_subtype: string | null, state = 'approved', role = 'seller') => ({ role, role_subtype, state });

  it('is the approved agent and Aqarati Broker grants, agent first', () => {
    expect(viasOf([grant('aqarati_broker'), grant('agent')])).toEqual(['agent', 'aqarati_broker']);
  });

  it('is nothing for a grant that is not approved, or that cannot list', () => {
    expect(viasOf([grant('agent', 'pending'), grant('aqarati_broker', 'suspended'), grant('development_company'), grant(null, 'approved', 'maintenance_provider')])).toEqual([]);
  });
});

describe('a listing pinned in the app', () => {
  const detail = example<Detail>('property-owner-detail-200.json');
  const pinned = { ...detail, point: { lat: 23.58801234567891, lng: 58.40987654321012 } };

  it('keeps a pin the form accepts (the app sends the raw map position), and an untouched pin is not a change', () => {
    const read = valuesOf(pinned);
    expect([read.lat, read.lng]).toEqual(['23.588012', '58.409877']);
    expect(stepProblems(read, 'location', { editing: true, selling: false, needsPhotoId: false, documents: [] })).toEqual({});
    expect(updateBody(read, { ...read, price: '99' }, 3)).toEqual({ version: 3, price: '99.000' });
  });
});

describe('a long description', () => {
  it('is whole in the draft, up to the 5,000 characters the form takes', () => {
    const description = 'x'.repeat(5000);
    expect(draftValues(draftOf(villa({ description }), 'details')).description).toBe(description);
  });
});
