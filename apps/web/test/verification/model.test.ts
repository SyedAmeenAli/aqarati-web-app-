import { describe, expect, it } from 'vitest';
import { canSend, documentRows, mainAction, withUploaded, type Grant, type DocumentMetadata } from '../../src/features/verification/model';

const GRANT = '0192a1b2-c3d4-7e5f-8a6b-000000000902';
const OTHER = '0192a1b2-c3d4-7e5f-8a6b-000000000903';

const grant = (overrides: Partial<Grant> = {}): Grant => ({
  grant_id: GRANT,
  role: 'professional',
  role_subtype: 'development',
  state: 'draft',
  submitted_documents: [],
  reason: null,
  next_step: 'submit_documents',
  reapply_after: null,
  ...overrides,
});

let n = 0;
const doc = (doc_type: string, state: string, more: Partial<DocumentMetadata> = {}): DocumentMetadata =>
  ({
    id: `0192a1b2-c3d4-7e5f-8a6b-${String(++n).padStart(12, '0')}`,
    grant_id: GRANT,
    doc_type,
    state,
    content_type: 'application/pdf',
    size_bytes: 2048,
    uploaded_at: '2026-12-01T08:00:00Z',
    expiry_date: null,
    rejection_reason_code: null,
    replaces_document_id: null,
    ...more,
  }) as DocumentMetadata;

const open = (rows: ReturnType<typeof documentRows>) => rows!.filter((row) => row.open).map((row) => row.type);

describe('verification: documents of a grant', () => {
  it('lists the required documents of the role in order, each with its current document', () => {
    const rows = documentRows(grant(), [doc('cr_certificate', 'uploaded'), doc('photo_id', 'uploaded', { grant_id: OTHER })]);
    expect(rows!.map((row) => [row.type, row.expiryTracked, row.current?.state ?? null])).toEqual([
      ['corporate_registration', false, null],
      ['cr_certificate', true, 'uploaded'],
      ['activity_licence', false, null],
      ['developer_licence', true, null],
    ]);
  });

  it('has no rows for a grant without documents to verify (buyer)', () => {
    expect(documentRows(grant({ role: 'buyer', role_subtype: null, next_step: 'none', state: 'approved' }), [])).toBeNull();
  });

  it('draft: every document not under review or approved is open for upload', () => {
    const rows = documentRows(grant(), [doc('corporate_registration', 'uploaded'), doc('cr_certificate', 'approved')]);
    expect(open(rows)).toEqual(['corporate_registration', 'activity_licence', 'developer_licence']);
  });

  it('two rejected of four documents: only those two are open for re-upload', () => {
    const rows = documentRows(
      grant({ state: 'resubmission_required', next_step: 'resubmit_documents' }),
      [
        doc('corporate_registration', 'approved'),
        doc('cr_certificate', 'rejected', { rejection_reason_code: 'EXPIRED', expiry_date: '2026-10-01' }),
        doc('activity_licence', 'approved'),
        doc('developer_licence', 'rejected', { rejection_reason_code: 'DOC_UNREADABLE', expiry_date: '2027-03-01' }),
      ],
    );
    expect(open(rows)).toEqual(['cr_certificate', 'developer_licence']);
    expect(rows!.find((row) => row.type === 'developer_licence')!.current!.rejection_reason_code).toBe('DOC_UNREADABLE');
  });

  it('resubmission: a replaced document stays open until the grant is sent back; approved ones never open', () => {
    const rows = documentRows(grant({ state: 'resubmission_required', next_step: 'resubmit_documents' }), [
      doc('corporate_registration', 'approved'),
      doc('cr_certificate', 'uploaded'),
      doc('activity_licence', 'expired'),
      doc('developer_licence', 'approved'),
    ]);
    expect(open(rows)).toEqual(['cr_certificate', 'activity_licence']);
  });

  it.each(['wait_for_review', 'reapply_after', 'contact_support', 'none'] as const)('%s: nothing is open', (next_step) => {
    expect(open(documentRows(grant({ next_step, state: 'pending_verification' }), [doc('cr_certificate', 'rejected')]))).toEqual([]);
  });

  it('ignores replaced and deleted documents, and falls back to the submitted documents of the grant', () => {
    const rows = documentRows(
      grant({
        state: 'pending_verification',
        next_step: 'wait_for_review',
        submitted_documents: [{ id: 's1', doc_type: 'activity_licence', state: 'pending_review', uploaded_at: null, expiry_date: null }],
      }),
      [doc('cr_certificate', 'replaced'), doc('cr_certificate', 'pending_review'), doc('developer_licence', 'deleted')],
    );
    expect(rows!.map((row) => row.current?.state ?? null)).toEqual([null, 'pending_review', 'pending_review', null]);
  });

  it('an upload in this page replaces the current document of its type', () => {
    const documents = [doc('cr_certificate', 'rejected')];
    const uploaded = doc('cr_certificate', 'uploaded');
    const next = withUploaded(documents, uploaded);
    expect(next.map((item) => item.state)).toEqual(['uploaded']);
    expect(withUploaded(next, doc('photo_id', 'uploaded')).map((item) => item.doc_type)).toEqual(['cr_certificate', 'photo_id']);
  });
});

describe('verification: main action', () => {
  it.each([
    ['submit_documents', 'submit'],
    ['resubmit_documents', 'resubmit'],
    ['wait_for_review', 'wait'],
    ['reapply_after', 'reapply'],
    ['contact_support', 'support'],
    ['none', 'none'],
  ] as const)('%s → %s', (next_step, action) => {
    expect(mainAction(grant({ next_step }))).toBe(action);
  });

  it('submit: only when every required document is uploaded', () => {
    const g = grant();
    const partial = [doc('corporate_registration', 'uploaded'), doc('cr_certificate', 'uploaded'), doc('activity_licence', 'uploaded')];
    expect(canSend(g, documentRows(g, partial)!)).toBe(false);
    const all = [...partial, doc('developer_licence', 'uploaded')];
    expect(canSend(g, documentRows(g, all)!)).toBe(true);
  });

  it('resubmit: only when no required document is still rejected, expired or missing', () => {
    const g = grant({ state: 'resubmission_required', next_step: 'resubmit_documents' });
    const before = [doc('corporate_registration', 'approved'), doc('cr_certificate', 'rejected'), doc('activity_licence', 'approved'), doc('developer_licence', 'rejected')];
    expect(canSend(g, documentRows(g, before)!)).toBe(false);
    const half = withUploaded(before, doc('cr_certificate', 'uploaded'));
    expect(canSend(g, documentRows(g, half)!)).toBe(false);
    const after = withUploaded(half, doc('developer_licence', 'uploaded'));
    expect(canSend(g, documentRows(g, after)!)).toBe(true);
  });

  it('nothing to send for the other steps', () => {
    const g = grant({ next_step: 'wait_for_review', state: 'pending_verification' });
    expect(canSend(g, documentRows(g, [])!)).toBe(false);
  });
});
