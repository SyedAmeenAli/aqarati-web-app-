// The sign-up fields and rules of the mobile app (apps/mobile/lib/utils/validators.dart and the sign-up forms),
// and the request bodies of POST /auth/sign-up and POST /invitations/{token}/accept. Email and password go to
// Firebase only; they are never part of a body built here.
import type { components } from '../../api/generated/openapi';
import type { Locale } from '../../lib/locale';
import { normaliseDigits } from './digits';

export { normaliseDigits, toArabicDigits } from './digits';

type Schemas = components['schemas'];
export type Purpose = Schemas['SignUpPurpose'];
export type ServiceType = Schemas['ServiceType'];
export type SignUpRequest = Schemas['SignUpRequest'];
export type InvitationAcceptance = Schemas['InvitationAcceptance'];

/** The six purposes, in the mobile app's order. */
export const PURPOSES: readonly Purpose[] = [
  'user_to_shop',
  'real_estate_agent',
  'construction_company',
  'development_company',
  'architecture_firm',
  'interior_exterior_design',
];

/** The path segment of each purpose's form (/<locale>/signup/<slug>). */
export const PURPOSE_SLUG: Record<Purpose, string> = {
  user_to_shop: 'user-to-shop',
  real_estate_agent: 'agent',
  construction_company: 'construction',
  development_company: 'development',
  architecture_firm: 'architecture',
  interior_exterior_design: 'interior-exterior',
};

export function purposeFromSlug(slug: string): Purpose | null {
  return PURPOSES.find((purpose) => PURPOSE_SLUG[purpose] === slug) ?? null;
}

/** The fields a path adds: agency name (agent), company (paths 3–6), required address, service type. */
export function pathFields(purpose: Purpose) {
  const company = purpose !== 'user_to_shop' && purpose !== 'real_estate_agent';
  return {
    agency: purpose === 'real_estate_agent',
    company,
    addressRequired: purpose === 'architecture_firm',
    serviceType: purpose === 'interior_exterior_design',
  };
}

/** The Terms and Privacy Policy versions accepted at sign-up (the API accepts only its configured ones). */
export const CONSENT = { terms_version: '0.1', privacy_version: '0.1' } as const;

/** What the form holds. Strings as typed; the password never leaves the browser except to Firebase. */
export interface SignUpValues {
  first_name: string;
  last_name: string;
  phone: string;
  email: string;
  password: string;
  retype: string;
  consent: boolean;
  agency_name: string;
  company_name: string;
  cr_number: string;
  licence_number: string;
  governorate_id: string;
  wilayat_id: string;
  area_id: string;
  address_line: string;
  service_type: ServiceType | '';
}

export const EMPTY_VALUES: SignUpValues = {
  first_name: '',
  last_name: '',
  phone: '',
  email: '',
  password: '',
  retype: '',
  consent: false,
  agency_name: '',
  company_name: '',
  cr_number: '',
  licence_number: '',
  governorate_id: '',
  wilayat_id: '',
  area_id: '',
  address_line: '',
  service_type: '',
};

/** The keys of messages.onboarding.errors. */
export type ErrorKey = keyof (typeof import('../../../messages/en.json'))['onboarding']['errors'];
/** A form field: the request path the API names in details[].field (without "body."), or a browser-only field. */
export type FieldErrors = Record<string, ErrorKey>;

const ADDRESS = 'organization.address.';

const PHONE_NOISE = /[\s()\-\u2010-\u2015\u2212\u200e\u200f\u202a-\u202e\u2066-\u2069]/g;
const OMAN_PHONE = /^(?:\+968|00968|968)?([79]\d{7})$/;

/** +968XXXXXXXX from the accepted formats (either digit set), or null. Omani mobiles only (7 or 9 first). */
export function normaliseOmanPhone(value: string): string | null {
  const match = OMAN_PHONE.exec(normaliseDigits(value).replace(PHONE_NOISE, ''));
  return match ? `+968${match[1]}` : null;
}

const length = (value: string) => [...value].length;

export function nameError(value: string): ErrorKey | null {
  const name = value.trim();
  if (!name) return 'nameRequired';
  if (length(name) > 60) return 'nameTooLong';
  return /[\u0000-\u001f\u007f-\u009f]/.test(name) ? 'nameInvalid' : null;
}

function orgNameError(value: string, required: ErrorKey): ErrorKey | null {
  const name = value.trim();
  if (!name) return required;
  return length(name) < 2 || length(name) > 120 ? 'orgNameLength' : null;
}

/** At least 8 characters, a capital letter, a number, and not a common password; the first failing rule. */
export function passwordProblem(password: string, isCommon: (password: string) => boolean): ErrorKey | null {
  if (length(password) < 8) return 'passwordTooShort';
  if (!/[A-Z]/.test(password)) return 'passwordNeedsUppercase';
  if (!/[0-9]/.test(password)) return 'passwordNeedsNumber';
  return isCommon(password) ? 'passwordTooCommon' : null;
}

/** The email as Firebase receives it. */
export const normaliseEmail = (value: string) => value.trim().toLowerCase();

function emailValid(value: string) {
  const email = value.trim();
  return email.length <= 254 && /^[^@\s]+@[^@\s]+\.[^@\s]+$/.test(email);
}

const addressStarted = (v: SignUpValues) => Boolean(v.governorate_id || v.wilayat_id || v.area_id || v.address_line.trim());

/** Name, phone, email, password, retype and consent: shared by the six paths and the invitation. */
function sharedErrors(v: SignUpValues, isCommon: (password: string) => boolean): FieldErrors {
  const errors: Record<string, ErrorKey | null> = {
    first_name: nameError(v.first_name),
    last_name: nameError(v.last_name),
    phone: normaliseOmanPhone(v.phone) ? null : 'phoneInvalid',
    email: emailValid(v.email) ? null : 'emailInvalid',
    password: passwordProblem(v.password, isCommon),
    retype: v.password === v.retype ? null : 'passwordMismatch',
    consent: v.consent ? null : 'consentRequired',
  };
  return clean(errors);
}

/** The optional or required address, CR and licence. */
function companyErrors(v: SignUpValues, addressRequired: boolean): FieldErrors {
  const line = v.address_line.trim();
  const cr = normaliseDigits(v.cr_number.trim());
  const licence = v.licence_number.trim();
  const errors: Record<string, ErrorKey | null> = {
    'organization.cr_number': !cr || /^[0-9]{5,10}$/.test(cr) ? null : 'crNumber',
    'organization.licence_number': !licence || /^[A-Za-z0-9/-]{3,30}$/.test(licence) ? null : 'licenceNumber',
  };
  if (addressRequired || addressStarted(v)) {
    errors[`${ADDRESS}wilayat_id`] = v.wilayat_id ? null : 'wilayatRequired';
    errors[`${ADDRESS}address_line`] = !line ? 'addressLineRequired' : length(line) > 200 ? 'addressLineTooLong' : null;
  }
  return clean(errors);
}

function clean(errors: Record<string, ErrorKey | null>): FieldErrors {
  return Object.fromEntries(Object.entries(errors).filter((entry): entry is [string, ErrorKey] => entry[1] !== null));
}

/** Every client check of a path (the server checks them again). Only failing fields are returned. */
export function validateSignUp(purpose: Purpose, v: SignUpValues, isCommon: (password: string) => boolean): FieldErrors {
  const { agency, company, addressRequired, serviceType } = pathFields(purpose);
  const errors = sharedErrors(v, isCommon);
  if (agency) Object.assign(errors, clean({ agency_name: orgNameError(v.agency_name, 'agencyNameRequired') }));
  if (company) {
    Object.assign(errors, clean({ 'organization.name': orgNameError(v.company_name, 'companyNameRequired') }), companyErrors(v, addressRequired));
  }
  if (serviceType && !v.service_type) errors.service_type = 'serviceTypeRequired';
  return errors;
}

/**
 * The first character and the whole domain of the invited email ("s***@example.test"). A hint in another shape
 * is not checked here (the API compares the full address), as on mobile.
 */
export function emailMatchesHint(email: string, hint: string): boolean {
  const parts = /^(.)\*+@(.+)$/.exec(hint.trim().toLowerCase());
  if (!parts) return true;
  const value = normaliseEmail(email);
  return value.charAt(0) === parts[1] && value.slice(value.indexOf('@') + 1) === parts[2];
}

/** The invitation form: the shared fields, the invited email, optional company details. */
export function validateInvitation(v: SignUpValues, isCommon: (password: string) => boolean, emailHint: string): FieldErrors {
  const errors = { ...sharedErrors(v, isCommon), ...companyErrors(v, false) };
  if (!errors.email && !emailMatchesHint(v.email, emailHint)) errors.email = 'emailMismatch';
  return errors;
}

/** The organization of a company path or an invitation, without the parts left empty. */
function organization(v: SignUpValues) {
  const cr = normaliseDigits(v.cr_number.trim());
  const licence = v.licence_number.trim();
  return {
    ...(addressStarted(v)
      ? { address: { address_line: v.address_line.trim(), wilayat_id: v.wilayat_id, ...(v.area_id ? { area_id: v.area_id } : {}) } }
      : {}),
    ...(cr ? { cr_number: cr } : {}),
    ...(licence ? { licence_number: licence } : {}),
  };
}

function person(v: SignUpValues, locale: Locale) {
  return {
    first_name: v.first_name.trim(),
    last_name: v.last_name.trim(),
    phone: normaliseOmanPhone(v.phone) ?? '',
    consent: { ...CONSENT },
    locale,
  };
}

/** POST /auth/sign-up: the fields of the purpose only (absent, never null, otherwise). */
export function signUpRequest(purpose: Purpose, v: SignUpValues, locale: Locale): SignUpRequest {
  const { agency, company, serviceType } = pathFields(purpose);
  return {
    purpose,
    ...person(v, locale),
    ...(agency ? { agency_name: v.agency_name.trim() } : {}),
    ...(company ? { organization: { name: v.company_name.trim(), ...organization(v) } } : {}),
    ...(serviceType && v.service_type ? { service_type: v.service_type } : {}),
  };
}

/** POST /invitations/{token}/accept: the company name comes from the invitation. */
export function invitationAcceptance(v: SignUpValues, locale: Locale): InvitationAcceptance {
  const details = organization(v);
  return { ...person(v, locale), ...(Object.keys(details).length > 0 ? { organization: details } : {}) };
}
