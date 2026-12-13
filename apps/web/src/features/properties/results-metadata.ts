import type { Metadata } from 'next';
import type { Locale } from '../../lib/locale';
import { listMetadata } from '../professionals/directory-metadata';
import { canonicalSearch, isIndexable, searchHref, type PropertySearch } from './search';

/**
 * Metadata of a property results page: a category and / or listing type page (optionally with a governorate) is
 * indexed under its own URL; any other combination, a later page or the map view is `noindex, follow` with its
 * category page as canonical. Outside production every page stays noindex.
 */
export function resultsMetadata({
  locale,
  search,
  title,
  description,
  siteName,
  env = process.env,
}: {
  locale: Locale;
  search: PropertySearch;
  title: string;
  description: string;
  siteName: string;
  env?: Record<string, string | undefined>;
}): Metadata {
  const canonical = canonicalSearch(search);
  return listMetadata({ locale, path: '/properties', href: (language) => searchHref(language, canonical), clean: isIndexable(search), title, description, siteName, env });
}
