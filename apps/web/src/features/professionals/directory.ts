import type { components } from '../../api/generated/openapi';
import type { Locale } from '../../lib/locale';
import { PROFESSIONAL_TYPES, SERVICE_TYPES, isDirectoryId, type ProfessionalType, type ServiceType } from './routes';

// The Development & Building directory URL (/<locale>/professionals?type=...&...): a type tab and the filters
// service_type, service_id, governorate_id, wilayat_id and area_id, all in the query. Values come from a visitor's URL: only
// known ones reach the API, anything else is dropped (and the page is then not a clean tab page).

type LocationTree = components['schemas']['LocationTree'];

export interface DirectoryQuery {
  type: ProfessionalType;
  serviceType?: ServiceType;
  /** One of the type's services (GET /reference/professional-services?type=); kept only once a type is picked. */
  serviceId?: string;
  governorateId?: string;
  wilayatId?: string;
  areaId?: string;
  cursor?: string;
}

export interface ParsedDirectoryQuery {
  query: DirectoryQuery;
  /** A type tab page and nothing else: the only kind of directory page that is indexed. */
  clean: boolean;
}

export const DEFAULT_TYPE: ProfessionalType = 'construction';
const CURSOR = /^[A-Za-z0-9_=.~-]{1,512}$/;

/** True for a value shaped like an API cursor (the value itself is only ever passed on). */
export const isCursor = (value: string): boolean => CURSOR.test(value);

type Search = Record<string, string | string[] | undefined>;

/** The query of a directory URL. Never throws; an empty value (an unselected filter of the form) counts as absent. */
export function parseDirectoryQuery(search: Search): ParsedDirectoryQuery {
  let clean = true;
  const take = (name: string, valid: (value: string) => boolean): string | undefined => {
    const raw = search[name];
    if (raw === undefined || raw === '') return undefined;
    if (typeof raw !== 'string' || !valid(raw)) {
      clean = false;
      return undefined;
    }
    return raw;
  };
  const known = <T extends string>(values: readonly T[]) => (value: string) => (values as readonly string[]).includes(value);

  const chosen = take('type', known(PROFESSIONAL_TYPES)) as ProfessionalType | undefined;
  const type = chosen ?? DEFAULT_TYPE;
  const query: DirectoryQuery = { type };
  const serviceType = take('service_type', (value) => type === 'interior_exterior' && known(SERVICE_TYPES)(value)) as ServiceType | undefined;
  const serviceId = take('service_id', (value) => chosen !== undefined && isDirectoryId(value));
  const governorateId = take('governorate_id', isDirectoryId);
  const wilayatId = take('wilayat_id', isDirectoryId);
  const areaId = take('area_id', isDirectoryId);
  const cursor = take('cursor', (value) => CURSOR.test(value));
  if (serviceType) query.serviceType = serviceType;
  if (serviceId) query.serviceId = serviceId;
  if (governorateId) query.governorateId = governorateId;
  if (wilayatId) query.wilayatId = wilayatId;
  if (areaId) query.areaId = areaId;
  if (cursor) query.cursor = cursor;
  return { query, clean: clean && !serviceType && !serviceId && !governorateId && !wilayatId && !areaId && !cursor };
}

/** The URL names a known type (a tab was picked): only then is the service filter offered. */
export const typeChosen = (search: Search): boolean => typeof search.type === 'string' && (PROFESSIONAL_TYPES as readonly string[]).includes(search.type);

/** Drops a service id that is not one of the type's services, with its cursor. Without the list the query stays. */
export function normalizeService(query: DirectoryQuery, services: readonly { id: string }[] | null): DirectoryQuery {
  if (!services || !query.serviceId || services.some((service) => service.id === query.serviceId)) return query;
  const next = { ...query };
  delete next.serviceId;
  delete next.cursor;
  return next;
}

/** Drops place ids that are not in the location tree or not under their parent. Without a tree the query stays as it is. */
export function normalizeLocations(query: DirectoryQuery, tree: LocationTree | null): DirectoryQuery {
  if (!tree) return query;
  const next = { ...query };
  const governorate = tree.governorates.find((item) => item.id === query.governorateId);
  if (query.governorateId && !governorate) delete next.governorateId;
  const wilayats = governorate ? governorate.wilayats : tree.governorates.flatMap((item) => item.wilayats);
  const wilayat = wilayats.find((item) => item.id === query.wilayatId);
  if (query.wilayatId && !wilayat) delete next.wilayatId;
  if (query.areaId && !wilayat?.areas.some((area) => area.id === query.areaId)) delete next.areaId;
  // A cursor belongs to the query it came from: with a corrected place the old cursor is dropped.
  if (query.cursor && (next.governorateId !== query.governorateId || next.wilayatId !== query.wilayatId || next.areaId !== query.areaId)) delete next.cursor;
  return next;
}

function search(values: [string, string | undefined][]): string {
  const params = new URLSearchParams();
  for (const [name, value] of values) if (value) params.set(name, value);
  return params.toString();
}

/** /<locale>/professionals?type=... with the query's filters (not the cursor). */
export function directoryHref(locale: Locale, query: DirectoryQuery): string {
  return `/${locale}/professionals?${search([
    ['type', query.type],
    ['service_type', query.serviceType],
    ['service_id', query.serviceId],
    ['governorate_id', query.governorateId],
    ['wilayat_id', query.wilayatId],
    ['area_id', query.areaId],
  ])}`;
}

/** The link of another tab: the place filters stay, the service type, the service and the cursor do not. */
export function tabHref(locale: Locale, type: ProfessionalType, query: DirectoryQuery): string {
  return directoryHref(locale, { type, governorateId: query.governorateId, wilayatId: query.wilayatId, areaId: query.areaId });
}

export type ApiQuery = { type: ProfessionalType; service_type?: ServiceType; service_id?: string; governorate_id?: string; wilayat_id?: string; area_id?: string; cursor?: string; bbox?: string; limit?: number };

/** The parameters of GET /professionals. */
export function apiQuery(query: DirectoryQuery, extra: { bbox?: string; limit?: number } = {}): ApiQuery {
  const result: ApiQuery = { type: query.type };
  if (query.serviceType) result.service_type = query.serviceType;
  if (query.serviceId) result.service_id = query.serviceId;
  if (query.governorateId) result.governorate_id = query.governorateId;
  if (query.wilayatId) result.wilayat_id = query.wilayatId;
  if (query.areaId) result.area_id = query.areaId;
  if (query.cursor) result.cursor = query.cursor;
  if (extra.bbox) result.bbox = extra.bbox;
  if (extra.limit) result.limit = extra.limit;
  return result;
}

/** Oman's bounds, the limits of the API's bbox. */
export const OMAN_BOUNDS = { west: 51.5, south: 16.5, east: 60, north: 26.5 };

const number = (value: number) => String(Number(value.toFixed(6)));

/**
 * The visible map box as the API's bbox value (minLng,minLat,maxLng,maxLat), clamped to Oman's bounds and rounded
 * to 6 decimals; null when nothing of the box is inside Oman or the box is empty.
 */
export function bboxParam(box: { west: number; south: number; east: number; north: number }): string | null {
  if (![box.west, box.south, box.east, box.north].every(Number.isFinite)) return null;
  const clamp = (value: number, min: number, max: number) => Math.min(max, Math.max(min, value));
  const west = clamp(box.west, OMAN_BOUNDS.west, OMAN_BOUNDS.east);
  const east = clamp(box.east, OMAN_BOUNDS.west, OMAN_BOUNDS.east);
  const south = clamp(box.south, OMAN_BOUNDS.south, OMAN_BOUNDS.north);
  const north = clamp(box.north, OMAN_BOUNDS.south, OMAN_BOUNDS.north);
  const value = [west, south, east, north].map(number);
  return Number(value[0]) < Number(value[2]) && Number(value[1]) < Number(value[3]) ? value.join(',') : null;
}

/** Whether a value is a bbox inside Oman's bounds with its minimum below its maximum. */
export function isBbox(value: string): boolean {
  if (!/^-?\d+(\.\d{1,6})?(,-?\d+(\.\d{1,6})?){3}$/.test(value)) return false;
  const [west, south, east, north] = value.split(',').map(Number) as [number, number, number, number];
  const { west: w, south: s, east: e, north: n } = OMAN_BOUNDS;
  return west >= w && east <= e && south >= s && north <= n && west < east && south < north;
}
