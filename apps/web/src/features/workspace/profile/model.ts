// The company profile (W6): what each section of the page sends with PATCH /organizations/{id}, and the checks of
// the contract. Bio, about us and contact hours apply at once (200); name, CR, licence, address, the office pin, the
// logo and a provider's categories and area open a change set (202) and the live values stay until a reviewer
// approves (as the app's organisation_details_screen.dart). Pure.
import { ApiError } from '../../../api/errors';
import type { components } from '../../../api/generated/openapi';
import { latinDigits, type Tone } from '../business';

type Schemas = components['schemas'];
export type Org = Schemas['Organization'];
export type OrgUpdate = Schemas['OrganizationUpdate'];
export type Pending = Schemas['OrganizationChangePending'];

export const DAYS = ['sun', 'mon', 'tue', 'wed', 'thu', 'fri', 'sat'] as const;
export type Day = (typeof DAYS)[number];
export type Problem = 'missing' | 'tooShort' | 'tooLong' | 'tooMany' | 'invalid' | 'outOfRange';
export type Problems = Record<string, Problem>;

const TIME = /^([01][0-9]|2[0-3]):[0-5][0-9]$/;

// ---- about the company (live at once) ----

export type DayHours = { on: boolean; open: string; close: string };
export type AboutValues = { bio: string; about_us: string; hours: Record<Day, DayHours> };

export function aboutValues(org: Org): AboutValues {
  const hours = Object.fromEntries(DAYS.map((day) => [day, { on: false, open: '08:00', close: '17:00' }])) as Record<Day, DayHours>;
  for (const { day, open, close } of org.contact_hours?.days ?? []) hours[day] = { on: true, open, close };
  return { bio: org.bio ?? '', about_us: org.about_us ?? '', hours };
}

function hoursOf(hours: Record<Day, DayHours>): Schemas['ContactHours'] {
  return { days: DAYS.filter((day) => hours[day].on).map((day) => ({ day, open: hours[day].open, close: hours[day].close })) };
}

export function aboutUpdate(org: Org, values: AboutValues): OrgUpdate | null {
  const update: OrgUpdate = { version: org.version };
  if (values.bio.trim() !== (org.bio ?? '')) update.bio = values.bio.trim();
  if (values.about_us.trim() !== (org.about_us ?? '')) update.about_us = values.about_us.trim();
  const hours = hoursOf(values.hours);
  if (JSON.stringify(hours) !== JSON.stringify(hoursOf(aboutValues(org).hours))) update.contact_hours = hours;
  return Object.keys(update).length > 1 ? update : null;
}

export function aboutProblems(values: AboutValues): Problems {
  const problems: Problems = {};
  if (values.bio.trim().length > 2000) problems.bio = 'tooLong';
  if (values.about_us.trim().length > 4000) problems.about_us = 'tooLong';
  for (const day of DAYS) {
    const { on, open, close } = values.hours[day];
    if (on && (!TIME.test(open) || !TIME.test(close) || open >= close)) problems[`hours_${day}`] = 'invalid';
  }
  return problems;
}

// ---- company details (change set) ----

export type DetailValues = { name: string; cr_number: string; licence_number: string; address_line: string; governorate_id: string; wilayat_id: string; area_id: string };

export function detailsValues(org: Org): DetailValues {
  return {
    name: org.name,
    cr_number: org.cr_number ?? '',
    licence_number: org.licence_number ?? '',
    address_line: org.address?.address_line ?? '',
    governorate_id: '',
    wilayat_id: org.address?.wilayat_id ?? '',
    area_id: org.address?.area_id ?? '',
  };
}

const cr = (values: DetailValues) => latinDigits(values.cr_number.trim());
const changed = (org: Org, values: DetailValues) => ({
  name: values.name.trim() !== org.name,
  cr_number: cr(values) !== (org.cr_number ?? ''),
  licence_number: values.licence_number.trim() !== (org.licence_number ?? ''),
  address:
    values.address_line.trim() !== (org.address?.address_line ?? '') ||
    values.wilayat_id !== (org.address?.wilayat_id ?? '') ||
    values.area_id !== (org.address?.area_id ?? ''),
});

export function detailsUpdate(org: Org, values: DetailValues): OrgUpdate | null {
  const is = changed(org, values);
  const update: OrgUpdate = { version: org.version };
  if (is.name) update.name = values.name.trim();
  if (is.cr_number) update.cr_number = cr(values);
  if (is.licence_number) update.licence_number = values.licence_number.trim();
  if (is.address) update.address = { address_line: values.address_line.trim(), wilayat_id: values.wilayat_id, area_id: values.area_id || null };
  return Object.keys(update).length > 1 ? update : null;
}

/** Only the changed fields are checked; a number already given cannot be emptied (it is needed for verification). */
export function detailsProblems(org: Org, values: DetailValues): Problems {
  const is = changed(org, values);
  const problems: Problems = {};
  const check = (field: string, problem: Problem | null) => {
    if (problem) problems[field] = problem;
  };
  const name = values.name.trim();
  const number = cr(values);
  const licence = values.licence_number.trim();
  if (is.name) check('name', name === '' ? 'missing' : name.length < 2 ? 'tooShort' : name.length > 120 ? 'tooLong' : null);
  if (is.cr_number) check('cr_number', number === '' ? 'missing' : /^[0-9]{5,10}$/.test(number) ? null : 'invalid');
  if (is.licence_number) check('licence_number', licence === '' ? 'missing' : /^[A-Za-z0-9/-]{3,30}$/.test(licence) ? null : 'invalid');
  if (is.address) {
    const line = values.address_line.trim();
    check('address_line', line === '' ? 'missing' : line.length > 200 ? 'tooLong' : null);
    check('wilayat_id', values.wilayat_id ? null : 'missing');
  }
  return problems;
}

// ---- services and area of a maintenance provider (change set) ----

const sameSet = (a: readonly string[], b: readonly string[]) => a.length === b.length && a.every((item) => b.includes(item));

export function servicesUpdate(org: Org, categories: string[], wilayats: string[]): OrgUpdate | null {
  const update: OrgUpdate = { version: org.version };
  if (!sameSet(categories, org.service_categories ?? [])) update.service_categories = categories;
  if (!sameSet(wilayats, org.service_area_wilayat_ids ?? [])) update.service_area_wilayat_ids = wilayats;
  return Object.keys(update).length > 1 ? update : null;
}

export function servicesProblems(categories: string[], wilayats: string[]): Problems {
  const problems: Problems = {};
  if (categories.length === 0) problems.service_categories = 'missing';
  else if (categories.length > 4) problems.service_categories = 'tooMany';
  if (wilayats.length === 0) problems.service_area_wilayat_ids = 'missing';
  else if (wilayats.length > 61) problems.service_area_wilayat_ids = 'tooMany';
  return problems;
}

// ---- the office pin and the logo (change set) ----

const DEGREES = /^\d{1,3}(\.\d{1,8})?$/;

/** A pin inside Oman's bounds (lat 16.5 to 26.5, lng 51.5 to 60.0), as the contract's OmanGeoPoint. */
export function pinProblem(latText: string, lngText: string): 'missing' | 'invalid' | 'outOfRange' | null {
  const lat = latinDigits(latText.trim());
  const lng = latinDigits(lngText.trim());
  if (lat === '' || lng === '') return 'missing';
  if (!DEGREES.test(lat) || !DEGREES.test(lng)) return 'invalid';
  const [y, x] = [Number(lat), Number(lng)];
  return y >= 16.5 && y <= 26.5 && x >= 51.5 && x <= 60 ? null : 'outOfRange';
}

export function pinOf(latText: string, lngText: string): Schemas['OmanGeoPoint'] {
  return { lat: Number(latinDigits(latText.trim())), lng: Number(latinDigits(lngText.trim())) };
}

export const MUSCAT: Schemas['OmanGeoPoint'] = { lat: 23.588, lng: 58.3829 };

/** Where the map of a pin opens: on the saved or typed pin when it is a valid pin in Oman, else on Muscat. */
export function mapStart(latText: string, lngText: string): Schemas['OmanGeoPoint'] {
  return pinProblem(latText, lngText) === null ? pinOf(latText, lngText) : MUSCAT;
}

export const LOGO_MAX_BYTES = 5 * 1024 * 1024;

/** One JPEG or PNG of at most 5 MB (the API reads the type from the content as well). */
export function logoProblem(file: { type: string; size: number }): 'type' | 'size' | null {
  if (file.type !== 'image/jpeg' && file.type !== 'image/png') return 'type';
  return file.size > LOGO_MAX_BYTES ? 'size' : null;
}

// ---- the company's verification ----

/** The verification chip: verified, refused or suspended, or waiting; a state the page does not know is neutral. */
export function verificationTone(state: string): Tone {
  if (state === 'approved') return 'success';
  if (state === 'rejected' || state === 'suspended') return 'danger';
  return state === 'draft' || state === 'pending_verification' || state === 'resubmission_required' ? 'pending' : 'neutral';
}

// ---- a section read again ----

const plain = (value: unknown): value is Record<string, unknown> => typeof value === 'object' && value !== null && !Array.isArray(value);

/**
 * A section's values once the profile was read again (another device saved first: VERSION_MISMATCH): what the owner
 * changed since the earlier read is kept, every other field takes the new value. Objects field by field; lists whole.
 */
export function rebase<T>(typed: T, before: T, after: T): T {
  if (plain(typed) && plain(before) && plain(after)) {
    return Object.fromEntries(Object.keys(after).map((key) => [key, rebase(typed[key], before[key], after[key])])) as T;
  }
  return JSON.stringify(typed) === JSON.stringify(before) ? after : typed;
}

// ---- answers ----

/** A 202: the change waits for review and the live values stay. */
export function sentForReview(answer: Org | Pending): answer is Pending {
  return 'pending_change_id' in answer;
}

export type SaveProblem = { kind: 'stale' | 'ownerOnly' | 'gone' | 'rateLimited' | 'network' } | { kind: 'api'; message: string };

/** Any answer not named here is shown in the API's own words (in the page language, from Accept-Language). */
export function saveProblemOf(error: unknown): SaveProblem {
  if (!(error instanceof ApiError)) return { kind: 'network' };
  if (error.kind !== 'response') return { kind: 'network' };
  if (error.code === 'VERSION_MISMATCH') return { kind: 'stale' };
  if (error.status === 403) return { kind: 'ownerOnly' };
  if (error.status === 404) return { kind: 'gone' };
  if (error.status === 429) return { kind: 'rateLimited' };
  return { kind: 'api', message: error.message };
}

/** After an upload: its Idempotency-Key is kept only while the outcome is unknown (no answer reached the page). */
export function keepsIntentKey(problem: SaveProblem | null): boolean {
  return problem?.kind === 'network';
}
