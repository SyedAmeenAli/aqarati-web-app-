// What the verification page shows per grant: its required documents with their current state, which of them are
// open for upload, and the main action from next_step. The API decides every transition; this only shapes the page.
import type { components } from '../../api/generated/openapi';
import type { Messages } from '../../lib/messages';
import { requiredDocuments, type ApplicantDocType } from '../documents/labels';
import type { DocumentMetadata } from '../documents/upload-queue';

export type Grant = components['schemas']['GrantVerification'];
export type { DocumentMetadata };

type Current = Pick<DocumentMetadata, 'id' | 'doc_type' | 'state' | 'expiry_date'> & Partial<Pick<DocumentMetadata, 'rejection_reason_code'>>;

export interface DocumentRow {
  type: ApplicantDocType;
  expiryTracked: boolean;
  /** The current document of this type, or null when none was uploaded. */
  current: Current | null;
  /** Whether a file may be uploaded for it now. */
  open: boolean;
}

export type MainAction = 'submit' | 'resubmit' | 'wait' | 'reapply' | 'support' | 'none';

const GONE = new Set(['replaced', 'deleted']);
const LOCKED = new Set(['pending_review', 'approved']);
/** Resubmission: what the reviewer sent back (rejected, expired), and its replacement until the grant is sent. */
const TO_REPLACE = new Set(['rejected', 'expired', 'uploaded']);

/** The rows of a grant, or null when its role has no documents to verify. */
export function documentRows(grant: Grant, documents: readonly DocumentMetadata[]): DocumentRow[] | null {
  const required = requiredDocuments(grant.role, grant.role_subtype);
  if (!required) return null;
  const current = (type: ApplicantDocType): Current | null =>
    documents.find((item) => item.grant_id === grant.grant_id && item.doc_type === type && !GONE.has(item.state)) ??
    grant.submitted_documents.find((item) => item.doc_type === type && !GONE.has(item.state)) ??
    null;
  return required.map(({ type, expiryTracked }) => {
    const doc = current(type);
    const open =
      grant.next_step === 'submit_documents'
        ? !doc || !LOCKED.has(doc.state)
        : grant.next_step === 'resubmit_documents'
          ? !doc || TO_REPLACE.has(doc.state)
          : false;
    return { type, expiryTracked, current: doc, open };
  });
}

export function mainAction(grant: Pick<Grant, 'next_step'>): MainAction {
  switch (grant.next_step) {
    case 'submit_documents':
      return 'submit';
    case 'resubmit_documents':
      return 'resubmit';
    case 'wait_for_review':
      return 'wait';
    case 'reapply_after':
      return 'reapply';
    case 'contact_support':
      return 'support';
    default:
      return 'none';
  }
}

/** Submit: every required document uploaded. Resubmit: none still rejected, expired or missing. */
export function canSend(grant: Grant, rows: readonly DocumentRow[]): boolean {
  switch (mainAction(grant)) {
    case 'submit':
      return rows.length > 0 && rows.every((row) => row.current?.state === 'uploaded');
    case 'resubmit':
      return rows.every((row) => row.current && !['rejected', 'expired'].includes(row.current.state));
    default:
      return false;
  }
}

/** The documents after an upload in this page: the new one replaces the current one of its grant and type. */
export function withUploaded(documents: readonly DocumentMetadata[], uploaded: DocumentMetadata): DocumentMetadata[] {
  return [...documents.filter((item) => !(item.grant_id === uploaded.grant_id && item.doc_type === uploaded.doc_type)), uploaded];
}

/** The name of a grant's role, as the sign-up purposes call it (also the home's banners). */
export function roleTitle(grant: { role: string; role_subtype: string | null }, t: Messages['verification']['roles']): string {
  if (grant.role_subtype && Object.hasOwn(t, grant.role_subtype)) return t[grant.role_subtype as keyof typeof t];
  return grant.role === 'provider' ? t.provider : t.business;
}
