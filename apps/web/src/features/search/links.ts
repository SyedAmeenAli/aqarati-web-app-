import { propertyHref } from '../../components/public/PropertyCard';
import type { Locale } from '../../lib/locale';
import type { SearchType } from './search';

// Where a search result and its See all lead. Every web path of global search is here, so a directory that moves
// changes this file only. A listing URL without its slug is redirected to the canonical one by proxy.ts.
const ITEM: Record<SearchType, string> = {
  properties: 'properties',
  professionals: 'professionals',
  providers: 'maintenance/providers',
};

const DIRECTORY: Record<SearchType, string> = {
  properties: 'properties',
  professionals: 'professionals',
  providers: 'maintenance',
};

/** The page of one result, in the same language, with its slug when the API gives one. */
export function searchItemHref(locale: Locale, type: SearchType, item: { id: string; slug?: string | null }): string {
  // Listings use the listing card's own link, so a search result and a card never disagree.
  if (type === 'properties') return propertyHref({ id: item.id, slug: item.slug ?? undefined }, locale);
  const slug = item.slug ? `/${encodeURIComponent(item.slug)}` : '';
  return `/${locale}/${ITEM[type]}/${encodeURIComponent(item.id)}${slug}`;
}

/** The directory of a group, opened with the same words. */
export function seeAllHref(locale: Locale, type: SearchType, q: string): string {
  return `/${locale}/${DIRECTORY[type]}?${new URLSearchParams({ q })}`;
}
