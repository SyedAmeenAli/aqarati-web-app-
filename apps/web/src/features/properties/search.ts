import type { components, paths } from '../../api/generated/openapi';
import type { Locale } from '../../lib/locale';
import { normaliseDigits } from '../onboarding/digits';
import { bboxParam, isBbox, isCursor } from '../professionals/directory';
import { isDirectoryId } from '../professionals/routes';

// The property results URL (/<locale>/properties?...): the query parameters of GET /properties with the same names
// and values, plus view=list|map for the web. The URL is the filter state. Values come from a visitor's URL: anything
// unknown or invalid is dropped, and the page then redirects to the clean URL (`changed`).

type Schemas = components['schemas'];
type Category = Schemas['PropertyCategory'];
type ListingType = Schemas['ListingType'];
type PropertyType = Schemas['PropertyType'];
type Sort = Schemas['PropertySort'];
export type ApiSearchQuery = NonNullable<paths['/properties']['get']['parameters']['query']>;
export type LocationTree = Schemas['LocationTree'];

export interface PropertySearch {
  category?: Category;
  listing_type?: ListingType;
  property_type?: PropertyType;
  governorate_id?: string;
  wilayat_id?: string;
  area_id?: string;
  price_min?: string;
  price_max?: string;
  beds?: number;
  baths?: number;
  land_min?: number;
  build_min?: number;
  bbox?: string;
  broker?: boolean;
  broker_id?: string;
  sort?: Sort;
  view?: 'list' | 'map';
  cursor?: string;
}

type Key = keyof PropertySearch;

/** The page size of the results list, on the server and for "load more". */
export const RESULTS_PAGE = 25;

export const CATEGORIES = ['residential', 'commercial', 'agriculture', 'industrial'] as const satisfies readonly Category[];
export const LISTING_TYPES = ['buy', 'rent', 'invest'] as const satisfies readonly ListingType[];
export const PROPERTY_TYPES = ['villa', 'apartment', 'land', 'office', 'shop', 'building', 'storage', 'farmhouse'] as const satisfies readonly PropertyType[];
export const SORTS = ['newest', 'price_asc', 'price_desc'] as const satisfies readonly Sort[];
// Every value of the contract's enums is offered (a new one fails the type check here).
type Unlisted =
  | Exclude<Category, (typeof CATEGORIES)[number]>
  | Exclude<ListingType, (typeof LISTING_TYPES)[number]>
  | Exclude<PropertyType, (typeof PROPERTY_TYPES)[number]>
  | Exclude<Sort, (typeof SORTS)[number]>;
export const ENUMS_COMPLETE: [Unlisted] extends [never] ? true : false = true;

const known = <T extends string>(values: readonly T[]) => (value: string): T | null => ((values as readonly string[]).includes(value) ? (value as T) : null);
const whole = (min: number, max: number) => (value: string) => {
  const digits = normaliseDigits(value.trim());
  return /^[0-9]{1,10}$/.test(digits) && Number(digits) >= min && Number(digits) <= max ? Number(digits) : null;
};
const id = (value: string) => (isDirectoryId(value) ? value : null);

/** An OMR amount typed in either digit set as the API's price (3 decimals, above zero, at most 9 whole digits), or null. */
export function parsePrice(value: string): string | null {
  const plain = normaliseDigits(value.trim()).replace(/[\s,٬]/g, '').replace('٫', '.').replace(/^0+(?=[0-9])/, '');
  const match = plain.match(/^([0-9]{1,9})(?:\.([0-9]{1,3}))?$/);
  if (!match) return null;
  const price = `${match[1]}.${(match[2] ?? '').padEnd(3, '0')}`;
  return Number(price) > 0 ? price : null;
}

function box(value: string): string | null {
  if (!isBbox(value)) return null;
  const [west, south, east, north] = value.split(',').map(Number) as [number, number, number, number];
  return bboxParam({ west, south, east, north });
}

/** Each parameter in URL order with the parser of its value (null: not valid). */
const PARSERS: { [K in Key]-?: (value: string) => PropertySearch[K] | null } = {
  category: known(CATEGORIES),
  listing_type: known(LISTING_TYPES),
  property_type: known(PROPERTY_TYPES),
  governorate_id: id,
  wilayat_id: id,
  area_id: id,
  price_min: parsePrice,
  price_max: parsePrice,
  beds: whole(0, 20),
  baths: whole(0, 20),
  land_min: whole(1, 2_147_483_647),
  build_min: whole(1, 2_147_483_647),
  bbox: box,
  broker: (value) => (value === 'true' ? true : value === 'false' ? false : null),
  broker_id: id,
  sort: known(SORTS),
  view: known(['list', 'map'] as const),
  cursor: (value) => (isCursor(value) ? value : null),
};

const KEYS = Object.keys(PARSERS) as Key[];

type Raw = Record<string, string | string[] | undefined>;

/**
 * True when a results URL has a parameter the page does not accept (utm_source, for example). The CDN leaves such
 * parameters out of its cache key (T313), so the page's redirect to the clean URL must not be kept: under the clean
 * URL's key it would send that URL to itself. proxy.ts marks these requests private, no-store.
 */
export function hasUnknownParameter(params: URLSearchParams): boolean {
  for (const name of params.keys()) if (!Object.hasOwn(PARSERS, name)) return true;
  return false;
}

/** The search of a results URL; `changed` when anything was dropped or rewritten (the page redirects then). Never throws. */
export function parseSearch(raw: Raw): { search: PropertySearch; changed: boolean } {
  const search: Record<string, unknown> = {};
  let changed = false;
  for (const [name, value] of Object.entries(raw)) {
    if (value === undefined) continue;
    const parse = Object.hasOwn(PARSERS, name) ? (PARSERS[name as Key] as (value: string) => unknown) : undefined;
    const parsed = parse && typeof value === 'string' ? parse(value) : null;
    if (parsed === null || parsed === undefined) {
      changed = true;
      continue;
    }
    if (String(parsed) !== value) changed = true;
    search[name] = parsed;
  }
  const result = search as PropertySearch;
  if (result.price_min && result.price_max && Number(result.price_min) > Number(result.price_max)) {
    delete result.price_max;
    changed = true;
  }
  // With a map box the API returns every pin at once: a cursor does not apply.
  if (result.bbox && result.cursor) {
    delete result.cursor;
    changed = true;
  }
  return { search: result, changed };
}

/** Drops place ids that are not in the location tree or not under their parent (and the cursor with them). */
export function normalizePlaces(search: PropertySearch, tree: LocationTree | null): { search: PropertySearch; changed: boolean } {
  if (!tree) return { search, changed: false };
  const next = { ...search };
  const governorate = tree.governorates.find((item) => item.id === search.governorate_id);
  if (search.governorate_id && !governorate) delete next.governorate_id;
  const wilayats = governorate ? governorate.wilayats : tree.governorates.flatMap((item) => item.wilayats);
  const wilayat = wilayats.find((item) => item.id === search.wilayat_id);
  if (search.wilayat_id && !wilayat) delete next.wilayat_id;
  if (search.area_id && !wilayat?.areas.some((area) => area.id === search.area_id)) delete next.area_id;
  const changed = next.governorate_id !== search.governorate_id || next.wilayat_id !== search.wilayat_id || next.area_id !== search.area_id;
  if (changed) delete next.cursor;
  return { search: next, changed };
}

/** The query string of a search, parameters in a fixed order. */
export function searchParams(search: PropertySearch): URLSearchParams {
  const params = new URLSearchParams();
  for (const key of KEYS) if (search[key] !== undefined) params.set(key, String(search[key]));
  return params;
}

/** /<locale>/properties with the search's parameters. */
export function searchHref(locale: Locale, search: PropertySearch): string {
  const query = searchParams(search).toString();
  return `/${locale}/properties${query ? `?${query}` : ''}`;
}

/** The parameters of GET /properties: everything but the view; with a map box, no cursor and no page size. */
export function apiSearchQuery(search: PropertySearch, extra: { cursor?: string; limit?: number } = {}): ApiSearchQuery {
  const query: ApiSearchQuery = omit(search, ['view', 'cursor']);
  if (query.bbox) return query;
  const next = extra.cursor ?? search.cursor;
  return { ...query, ...(next ? { cursor: next } : {}), ...(extra.limit ? { limit: extra.limit } : {}) };
}

const pick = (search: PropertySearch, keys: readonly Key[]): PropertySearch =>
  Object.fromEntries(keys.filter((key) => search[key] !== undefined).map((key) => [key, search[key]]));

/** The search without some of its parameters. */
export function omit(search: PropertySearch, keys: readonly Key[]): PropertySearch {
  return pick(search, KEYS.filter((key) => !keys.includes(key)));
}

const INDEXABLE: readonly Key[] = ['category', 'listing_type', 'governorate_id'];

/** Only category and / or listing type (optionally with a governorate): the pages search engines may index. */
export function isIndexable(search: PropertySearch): boolean {
  const keys = (Object.keys(search) as Key[]).filter((key) => search[key] !== undefined && !(key === 'view' && search.view === 'list'));
  if (!keys.every((key) => INDEXABLE.includes(key))) return false;
  return !search.governorate_id || Boolean(search.category || search.listing_type);
}

/** The canonical search: the page itself when it is indexable, otherwise its category page (category and listing type). */
export function canonicalSearch(search: PropertySearch): PropertySearch {
  return pick(search, isIndexable(search) ? INDEXABLE : ['category', 'listing_type']);
}

/** Reset: the category page, in the same view. */
export function resetHref(locale: Locale, search: PropertySearch): string {
  return searchHref(locale, pick(search, ['category', 'listing_type', 'view']));
}

/**
 * Apply: the clean URL of the filter form's values. The map box, the view and the broker of the current URL stay (the
 * map may have moved since the form was rendered); the cursor does not.
 */
export function appliedHref(locale: Locale, form: Iterable<[string, string]>, current: PropertySearch): string {
  const raw: Record<string, string> = {};
  for (const [name, value] of form) if (value !== '' && name !== 'cursor') raw[name] = value;
  for (const key of ['bbox', 'view', 'broker_id'] as const) {
    if (current[key] !== undefined) raw[key] = String(current[key]);
    else delete raw[key];
  }
  return searchHref(locale, parseSearch(raw).search);
}
