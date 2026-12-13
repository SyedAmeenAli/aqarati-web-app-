import 'server-only';
import { rendererClient } from '../../api/server';
import type { components } from '../../api/generated/openapi';
import type { Locale } from '../../lib/locale';
import { withCursor } from '../professionals/read';
import { apiSearchQuery, RESULTS_PAGE, type PropertySearch } from './search';

export type PropertyPage = components['schemas']['PropertyPage'];

/** The location tree of the filters is kept for an hour. */
export const LOCATIONS_KEEP_MS = 3_600_000;

/**
 * The first results page of a search as the renderer (public scope), with the cursor it was read with (none when the
 * API refused it as stale: the first page is shown), or null when the renderer is not configured. With a map box the
 * API returns every pin at once (up to 200). Any other failure is passed on (the error page).
 */
export async function readResults(locale: Locale, search: PropertySearch): Promise<{ page: PropertyPage; cursor?: string } | null> {
  const client = rendererClient();
  if (!client) return null;
  if (search.bbox) return { page: await client.get('/properties', { locale, query: apiSearchQuery(search) }) };
  const read = await withCursor(search.cursor, (cursor) => client.get('/properties', { locale, query: apiSearchQuery({ ...search, cursor }, { limit: RESULTS_PAGE }) }));
  return { page: read.value, cursor: read.cursor };
}
