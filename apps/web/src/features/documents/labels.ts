// Document types, reason codes and the documents each role needs: the same lists as the API and the mobile app
// (apps/mobile/lib/screens/verification/required_documents.dart). Their texts are in messages.documents.
import type { components } from '../../api/generated/openapi';

export type DocType = components['schemas']['DocType'];
export type ApplicantDocType = components['schemas']['ApplicantDocType'];
export type ReasonCode = components['schemas']['ReasonCode'];
export type Role = components['schemas']['Role'];
export type RoleSubtype = components['schemas']['RoleSubtype'];

/** Every value of a union, checked both ways by the compiler: a value added to the contract fails the build. */
const every =
  <T extends string>() =>
  <const L extends readonly T[]>(list: L & ([T] extends [L[number]] ? unknown : never)) =>
    list;

export const REASON_CODES = every<ReasonCode>()([
  'DOC_UNREADABLE',
  'DOC_WRONG_TYPE',
  'NAME_MISMATCH',
  'EXPIRED',
  'NOT_ON_REGISTRY',
  'LICENCE_CATEGORY_MISMATCH',
  'OWNER_MISMATCH',
  'DUPLICATE_LISTING',
  'PHOTOS_MISMATCH',
  'CALL_FAILED',
  'INCOMPLETE_SUBMISSION',
  'PORTFOLIO_NOT_OWN_WORK',
  'CONTACT_DETAILS_IN_PHOTO',
  'LOW_QUALITY',
  'NOT_A_PERSON_PHOTO',
  'OFFENSIVE',
  'CONTACT_DETAILS',
  'CHAT_ABUSE',
  'PRICE_IMPLAUSIBLE',
  'OTHER',
]);

export const APPLICANT_DOC_TYPES = every<ApplicantDocType>()([
  'photo_id',
  'agent_licence',
  'supporting',
  'cr_certificate',
  'municipal_licence',
  'activity_licence',
  'developer_licence',
  'corporate_registration',
]);

export const DOC_TYPES = every<DocType>()([...APPLICANT_DOC_TYPES, 'title_deed', 'owner_authorisation', 'trade_licence', 'reviewer_evidence']);

/** One document a grant needs; expiry-tracked types need an expiry date on upload (the API refuses it otherwise). */
export interface RequiredDocument {
  type: ApplicantDocType;
  expiryTracked: boolean;
}

const need = (type: ApplicantDocType, expiryTracked = false): RequiredDocument => ({ type, expiryTracked });
const AGENT = [need('photo_id'), need('agent_licence', true), need('supporting')];
const COMPANY = [need('cr_certificate', true), need('municipal_licence', true)];

/** By `role/subtype` (provider grants have no subtype), in the order the documents are shown. */
const REQUIRED: Record<string, readonly RequiredDocument[]> = {
  'seller/agent': AGENT,
  'seller/aqarati_broker': AGENT,
  'seller/owner': [need('photo_id')],
  'professional/construction': COMPANY,
  'professional/development': [need('corporate_registration'), need('cr_certificate', true), need('activity_licence'), need('developer_licence', true)],
  'professional/architecture': COMPANY,
  'professional/interior_exterior': COMPANY,
  provider: COMPANY,
};

/** The documents a grant of this role needs, or null when it has none to verify. */
export function requiredDocuments(role: Role, subtype: RoleSubtype | null): readonly RequiredDocument[] | null {
  const key = subtype ? `${role}/${subtype}` : role;
  return Object.hasOwn(REQUIRED, key) ? REQUIRED[key]! : null;
}
