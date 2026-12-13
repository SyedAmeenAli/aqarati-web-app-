// A development company's projects (W6): the form's fields by property type (the P3 attribute matrix, as the app's
// listing_form_rules.dart and projects_controller.dart), the checks of the contract, the review states and chips.
// Every project field is material: a new project and every edit go to review. Pure.
import { ApiError } from '../../../api/errors';
import type { components } from '../../../api/generated/openapi';
import { latinDigits, type Tone } from '../business';
import { pinOf, pinProblem } from '../profile/model';

type Schemas = components['schemas'];
export type MyProject = Schemas['MyProject'];
export type ProjectCreate = Schemas['ProjectCreate'];
export type ProjectUpdate = Schemas['ProjectUpdate'];
export type PropertyType = Schemas['PropertyType'];

export const PROPERTY_TYPES: readonly PropertyType[] = ['villa', 'apartment', 'land', 'office', 'shop', 'building', 'storage', 'farmhouse'];

export type ProjectValues = {
  name: string;
  property_type: string;
  bedrooms: string;
  bathrooms: string;
  land_sqm: string;
  area_sqm: string;
  governorate_id: string;
  wilayat_id: string;
  area_id: string;
  lat: string;
  lng: string;
};

export const EMPTY_PROJECT: ProjectValues = {
  name: '',
  property_type: '',
  bedrooms: '',
  bathrooms: '',
  land_sqm: '',
  area_sqm: '',
  governorate_id: '',
  wilayat_id: '',
  area_id: '',
  lat: '',
  lng: '',
};

export type NumberField = 'bedrooms' | 'bathrooms' | 'land_sqm' | 'area_sqm';
export const NUMBER_FIELDS: readonly NumberField[] = ['bedrooms', 'bathrooms', 'land_sqm', 'area_sqm'];
export type Applies = 'required' | 'optional' | 'notApplicable';

type Rules = { area: Applies; land: Applies; rooms: Applies };
const MATRIX: Record<PropertyType, Rules> = {
  villa: { area: 'required', land: 'optional', rooms: 'required' },
  apartment: { area: 'required', land: 'notApplicable', rooms: 'required' },
  land: { area: 'notApplicable', land: 'required', rooms: 'notApplicable' },
  office: { area: 'required', land: 'notApplicable', rooms: 'notApplicable' },
  shop: { area: 'required', land: 'notApplicable', rooms: 'notApplicable' },
  building: { area: 'required', land: 'optional', rooms: 'notApplicable' },
  storage: { area: 'required', land: 'optional', rooms: 'notApplicable' },
  farmhouse: { area: 'required', land: 'required', rooms: 'notApplicable' },
};

/** Whether a size or room field applies to a type; an unknown or missing type takes none. */
export function applies(type: string, field: NumberField): Applies {
  const rules = Object.hasOwn(MATRIX, type) ? MATRIX[type as PropertyType] : null;
  if (!rules) return 'notApplicable';
  return field === 'land_sqm' ? rules.land : field === 'area_sqm' ? rules.area : rules.rooms;
}

const RANGE: Record<NumberField, [number, number]> = { bedrooms: [0, 50], bathrooms: [0, 50], land_sqm: [1, 1_000_000], area_sqm: [1, 1_000_000] };

function whole(text: string): number | null {
  const value = latinDigits(text.trim());
  return /^\d{1,9}$/.test(value) ? Number(value) : null;
}

export type ProjectProblem = 'missing' | 'tooShort' | 'tooLong' | 'invalid' | 'outOfRange';

export function projectProblems(values: ProjectValues): Partial<Record<keyof ProjectValues | 'location', ProjectProblem>> {
  const problems: Partial<Record<keyof ProjectValues | 'location', ProjectProblem>> = {};
  const name = values.name.trim();
  if (name === '') problems.name = 'missing';
  else if ([...name].length < 2) problems.name = 'tooShort';
  else if ([...name].length > 120) problems.name = 'tooLong';
  if (!values.property_type) problems.property_type = 'missing';
  for (const field of NUMBER_FIELDS) {
    const rule = applies(values.property_type, field);
    if (rule === 'notApplicable') continue;
    if (values[field].trim() === '') {
      if (rule === 'required') problems[field] = 'missing';
      continue;
    }
    const value = whole(values[field]);
    const [min, max] = RANGE[field];
    if (value === null) problems[field] = 'invalid';
    else if (value < min || value > max) problems[field] = 'outOfRange';
  }
  if (!values.wilayat_id) problems.wilayat_id = 'missing';
  const pin = pinProblem(values.lat, values.lng);
  if (pin) problems.location = pin;
  return problems;
}

/** The request of a new project: the fields the type takes as whole numbers, null for the rest. */
export function createBody(values: ProjectValues): ProjectCreate {
  const number = (field: NumberField) => (applies(values.property_type, field) === 'notApplicable' ? null : whole(values[field]));
  return {
    name: values.name.trim(),
    property_type: values.property_type as PropertyType,
    bedrooms: number('bedrooms'),
    bathrooms: number('bathrooms'),
    land_sqm: number('land_sqm'),
    area_sqm: number('area_sqm'),
    wilayat_id: values.wilayat_id,
    area_id: values.area_id || null,
    location: pinOf(values.lat, values.lng),
  };
}

/** The form's values of one of the caller's projects. */
export function valuesOf(project: MyProject): ProjectValues {
  const text = (value: number | null) => (value === null ? '' : String(value));
  return {
    name: project.name,
    property_type: project.property_type,
    bedrooms: text(project.bedrooms),
    bathrooms: text(project.bathrooms),
    land_sqm: text(project.land_sqm),
    area_sqm: text(project.area_sqm),
    governorate_id: project.location_names.governorate.id,
    wilayat_id: project.location_names.wilayat.id,
    area_id: project.location_names.area?.id ?? '',
    lat: String(project.location.lat),
    lng: String(project.location.lng),
  };
}

/** An edit: only the changed fields with the version read; null when nothing changed. */
export function updateBody(project: MyProject, values: ProjectValues): ProjectUpdate | null {
  const next = createBody(values);
  const before = createBody(valuesOf(project));
  const update: Record<string, unknown> = { version: project.version };
  for (const key of Object.keys(next) as (keyof ProjectCreate)[]) {
    if (JSON.stringify(next[key]) !== JSON.stringify(before[key])) update[key] = next[key];
  }
  return Object.keys(update).length > 1 ? (update as ProjectUpdate) : null;
}

export type ProjectStage = 'live' | 'inReview' | 'needsChanges' | 'refused' | 'hidden';
const STAGES: Partial<Record<string, ProjectStage>> = { approved: 'live', pending: 'inReview', resubmission_required: 'needsChanges', rejected: 'refused', hidden: 'hidden' };

/** A state this build does not know is "in review", never "live". */
export function projectStage(project: Pick<MyProject, 'verification_state'>): ProjectStage {
  return (Object.hasOwn(STAGES, project.verification_state) ? STAGES[project.verification_state] : undefined) ?? 'inReview';
}

export function projectTone(stage: ProjectStage): Tone {
  return stage === 'live' ? 'success' : stage === 'refused' ? 'danger' : stage === 'hidden' ? 'neutral' : 'pending';
}

const changeOpen = (project: Pick<MyProject, 'pending_change'>) => project.pending_change?.state === 'pending';

/** The reviewer's reason code of a refused project or one that needs changes; null otherwise. */
export function projectReason(project: Pick<MyProject, 'verification_state' | 'rejection_reason'>): string | null {
  const stage = projectStage(project);
  return stage === 'refused' || stage === 'needsChanges' ? (project.rejection_reason ?? null) : null;
}

/** Projects are for development companies only, as the app: an approved development grant. */
export function isDeveloper(me: { role_grants: readonly { role: string; role_subtype?: string | null; state: string }[] }): boolean {
  return me.role_grants.some((grant) => grant.state === 'approved' && grant.role === 'professional' && grant.role_subtype === 'development');
}

/** The state chips (?state=): GET /me/projects has no state filter, so they filter in the browser. */
export const PROJECT_FILTERS = ['all', 'pending', 'approved', 'changes', 'resubmission_required', 'rejected', 'hidden'] as const;
export type ProjectFilter = (typeof PROJECT_FILTERS)[number];

export function projectFilterFrom(value: string | null | undefined): ProjectFilter {
  return (PROJECT_FILTERS as readonly string[]).includes(value ?? '') ? (value as ProjectFilter) : 'all';
}

export function keepsProject(filter: ProjectFilter, project: Pick<MyProject, 'verification_state' | 'pending_change'>): boolean {
  if (filter === 'all') return true;
  if (filter === 'changes') return changeOpen(project);
  return project.verification_state === filter;
}

/** A hidden project, or an approved one whose change set is open, takes no edit (409 ILLEGAL_TRANSITION). */
export function canEdit(project: Pick<MyProject, 'verification_state' | 'pending_change'>): boolean {
  return project.verification_state !== 'hidden' && !(project.verification_state === 'approved' && changeOpen(project));
}

export type ProjectSendProblem = { kind: 'roleNotApproved' | 'forbidden' | 'gone' | 'stale' | 'notEditable' | 'rateLimited' | 'network' } | { kind: 'api'; message: string };

export function projectProblemOf(error: unknown): ProjectSendProblem {
  if (!(error instanceof ApiError) || error.kind !== 'response') return { kind: 'network' };
  if (error.code === 'ROLE_NOT_APPROVED') return { kind: 'roleNotApproved' };
  if (error.status === 403) return { kind: 'forbidden' };
  if (error.status === 404) return { kind: 'gone' };
  if (error.code === 'VERSION_MISMATCH') return { kind: 'stale' };
  if (error.code === 'ILLEGAL_TRANSITION') return { kind: 'notEditable' };
  if (error.code === 'IDEMPOTENCY_IN_PROGRESS') return { kind: 'network' };
  if (error.status === 429) return { kind: 'rateLimited' };
  return { kind: 'api', message: error.message };
}
