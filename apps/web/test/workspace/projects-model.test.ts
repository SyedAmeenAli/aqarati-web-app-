import { describe, expect, it } from 'vitest';
import { ApiError } from '../../src/api/errors';
import {
  applies,
  canEdit,
  createBody,
  EMPTY_PROJECT,
  isDeveloper,
  keepsProject,
  PROJECT_FILTERS,
  projectFilterFrom,
  projectProblemOf,
  projectProblems,
  projectReason,
  projectStage,
  updateBody,
  valuesOf,
  type MyProject,
} from '../../src/features/workspace/projects/model';

const G = '0192a1b2-c3d4-7e5f-8a6b-000000009100';
const W = '0192a1b2-c3d4-7e5f-8a6b-000000009101';
const place = (id: string) => ({ id, name_en: 'x', name_ar: 'x' });

const project = (overrides: Partial<MyProject> = {}): MyProject => ({
  id: '0192a1b2-c3d4-7e5f-8a6b-000000006001',
  version: 2,
  name: 'Sample Villas',
  property_type: 'villa',
  bedrooms: 4,
  bathrooms: 3,
  land_sqm: 500,
  area_sqm: 320,
  location_names: { governorate: place(G), wilayat: place(W), area: null },
  location: { lat: 23.6, lng: 58.2 },
  verification_state: 'approved',
  rejection_reason: null,
  pending_change: null,
  created_at: '2026-11-01T06:00:00Z',
  updated_at: '2026-11-01T06:00:00Z',
  ...overrides,
});

const villa = { ...EMPTY_PROJECT, name: 'Sample Villas', property_type: 'villa', bedrooms: '4', bathrooms: '3', area_sqm: '320', governorate_id: G, wilayat_id: W, lat: '23.6', lng: '58.2' };

describe('the attribute matrix of the project form (as the app)', () => {
  it('asks rooms for villas and apartments, land for land, and both sizes for farmhouses', () => {
    expect(applies('villa', 'bedrooms')).toBe('required');
    expect(applies('villa', 'land_sqm')).toBe('optional');
    expect(applies('land', 'bedrooms')).toBe('notApplicable');
    expect(applies('land', 'land_sqm')).toBe('required');
    expect(applies('office', 'bathrooms')).toBe('notApplicable');
    expect(applies('farmhouse', 'land_sqm')).toBe('required');
    expect(applies('', 'area_sqm')).toBe('notApplicable');
  });

  it('a complete villa has no problems; missing fields are named', () => {
    expect(projectProblems(villa)).toEqual({});
    expect(projectProblems(EMPTY_PROJECT)).toEqual({ name: 'missing', property_type: 'missing', wilayat_id: 'missing', location: 'missing' });
    expect(projectProblems({ ...villa, bedrooms: '', area_sqm: '0', lat: '10' })).toEqual({ bedrooms: 'missing', area_sqm: 'outOfRange', location: 'outOfRange' });
  });

  it('sends what the type takes, as whole numbers, and null for the rest', () => {
    expect(createBody({ ...villa, property_type: 'land', land_sqm: '٦٠٠' })).toEqual({
      name: 'Sample Villas',
      property_type: 'land',
      bedrooms: null,
      bathrooms: null,
      land_sqm: 600,
      area_sqm: null,
      wilayat_id: W,
      area_id: null,
      location: { lat: 23.6, lng: 58.2 },
    });
  });

  it('an edit sends only the changed fields with the version read', () => {
    const values = { ...valuesOf(project()), bedrooms: '5' };
    expect(updateBody(project(), values)).toEqual({ version: 2, bedrooms: 5 });
    expect(updateBody(project(), valuesOf(project()))).toBeNull();
  });
});

describe('project states, chips and edits', () => {
  it('shows the review state in the owner’s words, and an unknown state as in review', () => {
    expect(projectStage(project())).toBe('live');
    expect(projectStage(project({ verification_state: 'pending' }))).toBe('inReview');
    expect(projectStage(project({ verification_state: 'resubmission_required' }))).toBe('needsChanges');
    expect(projectStage(project({ verification_state: 'rejected' }))).toBe('refused');
    expect(projectStage(project({ verification_state: 'hidden' }))).toBe('hidden');
    expect(projectStage(project({ verification_state: 'new_state' as never }))).toBe('inReview');
  });

  it('filters in the browser (GET /me/projects has no state filter), from a fixed list', () => {
    expect(PROJECT_FILTERS).toEqual(['all', 'pending', 'approved', 'changes', 'resubmission_required', 'rejected', 'hidden']);
    expect(projectFilterFrom('changes')).toBe('changes');
    expect(projectFilterFrom('x')).toBe('all');
    const change = project({ pending_change: { id: W, state: 'pending', submitted_at: '2026-12-01T06:00:00Z', fields: ['bedrooms'] } });
    expect(keepsProject('changes', change)).toBe(true);
    expect(keepsProject('changes', project())).toBe(false);
    expect(keepsProject('approved', project())).toBe(true);
    expect(keepsProject('pending', project())).toBe(false);
  });

  it('a hidden project, or an approved one with a change in review, cannot be edited', () => {
    expect(canEdit(project())).toBe(true);
    expect(canEdit(project({ verification_state: 'rejected' }))).toBe(true);
    expect(canEdit(project({ verification_state: 'hidden' }))).toBe(false);
    expect(canEdit(project({ pending_change: { id: W, state: 'pending', submitted_at: '2026-12-01T06:00:00Z', fields: [] } }))).toBe(false);
  });

  it('names the answers of a send: ROLE_NOT_APPROVED leads to the verification status', () => {
    expect(projectProblemOf(new ApiError('response', 403, 'ROLE_NOT_APPROVED'))).toEqual({ kind: 'roleNotApproved' });
    expect(projectProblemOf(new ApiError('response', 403, 'FORBIDDEN'))).toEqual({ kind: 'forbidden' });
    expect(projectProblemOf(new ApiError('response', 409, 'VERSION_MISMATCH'))).toEqual({ kind: 'stale' });
    expect(projectProblemOf(new ApiError('response', 409, 'ILLEGAL_TRANSITION'))).toEqual({ kind: 'notEditable' });
    expect(projectProblemOf(new ApiError('network', 0))).toEqual({ kind: 'network' });
    expect(projectProblemOf(new ApiError('response', 400, 'VALIDATION_FAILED', 'Land size is needed.'))).toEqual({ kind: 'api', message: 'Land size is needed.' });
  });

  it('a project that is no longer there (404) is gone, never shown in the API words', () => {
    expect(projectProblemOf(new ApiError('response', 404, 'NOT_FOUND', 'Not found.'))).toEqual({ kind: 'gone' });
  });

  it("the reviewer's reason shows for a refused project or one that needs changes only", () => {
    expect(projectReason(project({ verification_state: 'rejected', rejection_reason: 'PHOTOS_MISMATCH' }))).toBe('PHOTOS_MISMATCH');
    expect(projectReason(project({ verification_state: 'resubmission_required', rejection_reason: 'INCOMPLETE_SUBMISSION' }))).toBe('INCOMPLETE_SUBMISSION');
    expect(projectReason(project({ verification_state: 'approved', rejection_reason: 'PHOTOS_MISMATCH' }))).toBeNull();
    expect(projectReason(project({ verification_state: 'rejected', rejection_reason: null }))).toBeNull();
  });
});

describe('projects are for development companies only (as the app)', () => {
  const me = (grants: { role: string; role_subtype: string | null; state: string }[]) => ({ role_grants: grants }) as never;

  it('an approved development grant opens them', () => {
    expect(isDeveloper(me([{ role: 'professional', role_subtype: 'development', state: 'approved' }]))).toBe(true);
  });

  it('a construction firm, a provider or a development grant not approved does not', () => {
    expect(isDeveloper(me([{ role: 'professional', role_subtype: 'construction', state: 'approved' }]))).toBe(false);
    expect(isDeveloper(me([{ role: 'provider', role_subtype: null, state: 'approved' }]))).toBe(false);
    expect(isDeveloper(me([{ role: 'professional', role_subtype: 'development', state: 'pending_verification' }]))).toBe(false);
  });
});
