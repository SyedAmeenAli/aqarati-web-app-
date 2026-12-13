import { describe, expect, it } from 'vitest';
import { ApiError } from '../../src/api/errors';
import {
  aboutProblems,
  aboutUpdate,
  aboutValues,
  detailsProblems,
  detailsUpdate,
  detailsValues,
  keepsIntentKey,
  logoProblem,
  mapStart,
  MUSCAT,
  pinProblem,
  rebase,
  saveProblemOf,
  sentForReview,
  servicesProblems,
  servicesUpdate,
  verificationTone,
  type Org,
} from '../../src/features/workspace/profile/model';

const W1 = '0192a1b2-c3d4-7e5f-8a6b-000000009101';
const W2 = '0192a1b2-c3d4-7e5f-8a6b-000000009102';

const org = (overrides: Partial<Org> = {}): Org => ({
  id: '0192a1b2-c3d4-7e5f-8a6b-000000007001',
  name: 'Sample Developments',
  bio: 'Homes in Muscat.',
  about_us: null,
  contact_hours: { days: [{ day: 'sun', open: '08:00', close: '17:00' }] },
  address: { address_line: 'Way 1, Building 2', wilayat_id: W1, area_id: null },
  cr_number: '1234567',
  licence_number: 'LIC-1',
  service_type: null,
  state: 'approved',
  version: 4,
  kind: 'development',
  verification: { state: 'approved' },
  pending_change: null,
  hq_location: null,
  logo_url: null,
  service_categories: [],
  service_area_wilayat_ids: [],
  ...overrides,
});

describe('about the company: bio, about us and contact hours go live at once', () => {
  it('sends only what changed, with the version read', () => {
    const values = { ...aboutValues(org()), bio: 'New homes in Muscat and Seeb.' };
    expect(aboutUpdate(org(), values)).toEqual({ version: 4, bio: 'New homes in Muscat and Seeb.' });
  });

  it('sends nothing when nothing changed', () => {
    expect(aboutUpdate(org(), aboutValues(org()))).toBeNull();
  });

  it('sends the open days as contact hours, in week order', () => {
    const values = aboutValues(org());
    values.hours.mon = { on: true, open: '09:00', close: '13:00' };
    expect(aboutUpdate(org(), values)).toEqual({
      version: 4,
      contact_hours: { days: [{ day: 'sun', open: '08:00', close: '17:00' }, { day: 'mon', open: '09:00', close: '13:00' }] },
    });
  });

  it('refuses a bio over 2000 or about us over 4000 characters, and hours that close before they open', () => {
    const values = { ...aboutValues(org()), bio: 'x'.repeat(2001), about_us: 'y'.repeat(4001) };
    values.hours.tue = { on: true, open: '18:00', close: '09:00' };
    expect(aboutProblems(values)).toEqual({ bio: 'tooLong', about_us: 'tooLong', hours_tue: 'invalid' });
  });
});

describe('company details: name, CR, licence and address make a change set', () => {
  it('sends only the changed material fields', () => {
    const values = { ...detailsValues(org()), address_line: 'Way 9, Building 4', wilayat_id: W2 };
    expect(detailsUpdate(org(), values)).toEqual({ version: 4, address: { address_line: 'Way 9, Building 4', wilayat_id: W2, area_id: null } });
    expect(detailsUpdate(org(), detailsValues(org()))).toBeNull();
  });

  it('checks the formats of the contract', () => {
    const values = { ...detailsValues(org()), name: 'A', cr_number: '12', licence_number: 'no spaces allowed', address_line: '', wilayat_id: '' };
    expect(detailsProblems(org(), values)).toEqual({ name: 'tooShort', cr_number: 'invalid', licence_number: 'invalid', address_line: 'missing', wilayat_id: 'missing' });
  });

  it('a number already given cannot be emptied', () => {
    expect(detailsProblems(org(), { ...detailsValues(org()), cr_number: '' })).toEqual({ cr_number: 'missing' });
  });
});

describe('services and area of a maintenance provider', () => {
  const provider = org({ kind: null, service_categories: ['plumber'], service_area_wilayat_ids: [W1] });

  it('sends the categories and wilayats that changed', () => {
    expect(servicesUpdate(provider, ['plumber', 'ac'], [W1])).toEqual({ version: 4, service_categories: ['plumber', 'ac'] });
    expect(servicesUpdate(provider, ['plumber'], [W1, W2])).toEqual({ version: 4, service_area_wilayat_ids: [W1, W2] });
    expect(servicesUpdate(provider, ['plumber'], [W1])).toBeNull();
  });

  it('needs 1 to 4 categories and at least one wilayat', () => {
    expect(servicesProblems([], [])).toEqual({ service_categories: 'missing', service_area_wilayat_ids: 'missing' });
    expect(servicesProblems(['a', 'b', 'c', 'd', 'e'], [W1])).toEqual({ service_categories: 'tooMany' });
  });
});

describe('the office pin and the logo', () => {
  it('a pin must lie inside Oman', () => {
    expect(pinProblem('23.58', '58.4')).toBeNull();
    expect(pinProblem('٢٣٫٥٨', '٥٨٫٤')).toBeNull();
    expect(pinProblem('', '')).toBe('missing');
    expect(pinProblem('40', '58')).toBe('outOfRange');
    expect(pinProblem('abc', '58')).toBe('invalid');
  });

  it('a logo is one JPEG or PNG of at most 5 MB', () => {
    expect(logoProblem({ type: 'image/png', size: 1000 })).toBeNull();
    expect(logoProblem({ type: 'image/jpeg', size: 5 * 1024 * 1024 })).toBeNull();
    expect(logoProblem({ type: 'image/gif', size: 1000 })).toBe('type');
    expect(logoProblem({ type: 'image/png', size: 5 * 1024 * 1024 + 1 })).toBe('size');
  });
});

describe('the answers of a save', () => {
  it('a 202 change set keeps the live values: the page says it goes live after review', () => {
    const pending = { pending_change_id: W1, organization: org({ pending_change: { id: W1, state: 'pending', submitted_at: '2026-12-01T06:00:00Z', fields: ['address'] } }) };
    expect(sentForReview(pending)).toBe(true);
    expect(sentForReview(org())).toBe(false);
  });

  it('names the problems; any other answer of the API is shown in its own words', () => {
    expect(saveProblemOf(new ApiError('response', 409, 'VERSION_MISMATCH'))).toEqual({ kind: 'stale' });
    expect(saveProblemOf(new ApiError('response', 403, 'FORBIDDEN'))).toEqual({ kind: 'ownerOnly' });
    expect(saveProblemOf(new ApiError('response', 429, 'RATE_LIMITED'))).toEqual({ kind: 'rateLimited' });
    expect(saveProblemOf(new ApiError('network', 0))).toEqual({ kind: 'network' });
    // A provider removing a category that still has future bookings: the API's answer is shown as it is.
    expect(saveProblemOf(new ApiError('response', 409, 'ILLEGAL_TRANSITION', 'This category still has upcoming bookings.'))).toEqual({
      kind: 'api',
      message: 'This category still has upcoming bookings.',
    });
  });
});

describe('the logo upload key (one Idempotency-Key per intent)', () => {
  it('keeps the key when the outcome is unknown, so trying again is the same upload', () => {
    expect(keepsIntentKey(saveProblemOf(new ApiError('network', 0)))).toBe(true);
    expect(keepsIntentKey(saveProblemOf(new ApiError('timeout', 0)))).toBe(true);
  });

  it('lets the key go once the API has answered, either way', () => {
    expect(keepsIntentKey(null)).toBe(false);
    expect(keepsIntentKey(saveProblemOf(new ApiError('response', 403, 'FORBIDDEN')))).toBe(false);
    expect(keepsIntentKey(saveProblemOf(new ApiError('response', 400, 'VALIDATION_FAILED', 'Sample answer.')))).toBe(false);
  });
});

describe('the map of a pin starts on the saved pin', () => {
  it('a saved or typed pin inside Oman is where the map opens', () => {
    expect(mapStart('23.6', '58.4')).toEqual({ lat: 23.6, lng: 58.4 });
    expect(mapStart('١٧٫٠٢', '٥٤٫١')).toEqual({ lat: 17.02, lng: 54.1 });
  });

  it('no pin, or one that is not a valid pin in Oman, opens on Muscat', () => {
    const muscat = { lat: 23.588, lng: 58.3829 };
    expect(mapStart('', '')).toEqual(muscat);
    expect(mapStart('abc', '58.4')).toEqual(muscat);
    expect(mapStart('51.5', '0.1')).toEqual(muscat);
    // The page tells "no pin" (zoomed out) from a pin on the same spot by this object.
    expect(mapStart('', '')).toBe(MUSCAT);
    expect(mapStart('23.588', '58.3829')).not.toBe(MUSCAT);
  });
});

describe('the verification chip of the company', () => {
  it('approved is success, refused and suspended are danger, the rest wait', () => {
    expect(verificationTone('approved')).toBe('success');
    expect(verificationTone('rejected')).toBe('danger');
    expect(verificationTone('suspended')).toBe('danger');
    for (const state of ['draft', 'pending_verification', 'resubmission_required']) expect(verificationTone(state), state).toBe('pending');
    expect(verificationTone('later_state')).toBe('neutral');
  });
});

describe('rebase: after the profile is read again (VERSION_MISMATCH), what the owner typed is kept', () => {
  it('a field the owner changed keeps the typed value; an untouched field takes the new value', () => {
    const before = aboutValues(org());
    const typed = { ...before, about_us: 'Typed about us.' };
    const after = aboutValues(org({ bio: 'Changed on another device.', version: 5 }));
    expect(rebase(typed, before, after)).toEqual({ ...after, about_us: 'Typed about us.' });
  });

  it('nested values are kept day by day', () => {
    const before = aboutValues(org());
    const typed = aboutValues(org());
    typed.hours.mon = { on: true, open: '09:00', close: '13:00' };
    const after = aboutValues(org({ contact_hours: { days: [{ day: 'sun', open: '07:00', close: '15:00' }] } }));
    const result = rebase(typed, before, after);
    expect(result.hours.mon).toEqual({ on: true, open: '09:00', close: '13:00' });
    expect(result.hours.sun).toEqual({ on: true, open: '07:00', close: '15:00' });
  });

  it('lists are kept or taken whole', () => {
    const before = { chosen: ['ac'], area: [W1] };
    expect(rebase({ chosen: ['ac', 'plumber'], area: [W1] }, before, { chosen: ['pool'], area: [W2] })).toEqual({ chosen: ['ac', 'plumber'], area: [W2] });
  });

  it('the result sends only the owner\'s change against the new version', () => {
    const before = aboutValues(org());
    const newer = org({ bio: 'Changed on another device.', version: 5 });
    const kept = rebase({ ...before, about_us: 'Typed about us.' }, before, aboutValues(newer));
    expect(aboutUpdate(newer, kept)).toEqual({ version: 5, about_us: 'Typed about us.' });
  });
});
