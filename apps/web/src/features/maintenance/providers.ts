import type { components } from '../../api/generated/openapi';
import type { OrgCardItem } from '../../components/public/OrgCard';
import type { Locale } from '../../lib/locale';
import { isCursor } from '../professionals/directory';
import { canonicalDetailPath, isDirectoryId } from '../professionals/routes';
import { withoutContactDetails } from '../professionals/text';
import { isMediaUrl } from '../properties/listing';

// The provider list of a category (/<locale>/maintenance/<category>?wilayat_id=...&cursor=...). Values come from a
// visitor's URL: only well-formed ones reach the API, anything else is dropped (and the page is then not the clean
// category page). The API keeps only providers whose service area includes the wilayat.

type LocationTree = components['schemas']['LocationTree'];
export type ProviderCard = components['schemas']['ProviderCard'];

export interface ProviderQuery {
  wilayatId?: string;
  cursor?: string;
}

type Search = Record<string, string | string[] | undefined>;

/** The query of a category URL. Never throws; an empty value (an unselected filter of the form) counts as absent. */
export function parseProviderQuery(search: Search): { query: ProviderQuery; clean: boolean } {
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
  const query: ProviderQuery = {};
  const wilayatId = take('wilayat_id', isDirectoryId);
  const cursor = take('cursor', isCursor);
  if (wilayatId) query.wilayatId = wilayatId;
  if (cursor) query.cursor = cursor;
  return { query, clean: clean && !wilayatId && !cursor };
}

/** Drops a wilayat that is not in the location tree (and the cursor that belonged to it). Without a tree the query stays. */
export function normalizeWilayat(query: ProviderQuery, tree: LocationTree | null): ProviderQuery {
  if (!tree || !query.wilayatId) return query;
  const known = tree.governorates.some((governorate) => governorate.wilayats.some((wilayat) => wilayat.id === query.wilayatId));
  return known ? query : {};
}

/** /<locale>/maintenance/<category> with the wilayat filter (not the cursor). */
export function providersHref(locale: Locale, category: string, query: ProviderQuery): string {
  const path = `/${locale}/maintenance/${category}`;
  return query.wilayatId ? `${path}?${new URLSearchParams({ wilayat_id: query.wilayatId })}` : path;
}

export type ProviderApiQuery = { category: string; wilayat_id?: string; cursor?: string; bbox?: string; limit?: number };

/** The parameters of GET /maintenance/providers. */
export function providerApiQuery(category: string, query: ProviderQuery, extra: { bbox?: string; limit?: number } = {}): ProviderApiQuery {
  const result: ProviderApiQuery = { category };
  if (query.wilayatId) result.wilayat_id = query.wilayatId;
  if (query.cursor) result.cursor = query.cursor;
  if (extra.bbox) result.bbox = extra.bbox;
  if (extra.limit) result.limit = extra.limit;
  return result;
}

export const providerHref = (card: Pick<ProviderCard, 'id' | 'slug'>, locale: Locale) => canonicalDetailPath('maintenance/providers', locale, card.id, card.slug);

/** The categories of a provider in the page language ("Plumber · AC"); a key the list does not name stays a key. */
export function categoriesLine(keys: readonly string[], names: Record<string, string>): string {
  return keys.map((key) => names[key] ?? key).join(' · ');
}

/** A provider for OrgCard: the logo only from the media host, the rating only once there is a review, verified. */
export function providerCardItem(card: ProviderCard, locale: Locale, names: Record<string, string>, mediaOrigin: string | null): OrgCardItem {
  return {
    id: card.id,
    name: withoutContactDetails(card.name),
    href: providerHref(card, locale),
    logoUrl: card.logo_url && isMediaUrl(card.logo_url, mediaOrigin) ? card.logo_url : null,
    line: categoriesLine(card.categories, names),
    rating: card.rating_count > 0 ? card.rating_avg : null,
    reviewCount: card.rating_count,
    verified: true,
    coverKind: 'maintenance',
  };
}
