import 'server-only';
import { cache } from 'react';
import { rendererClient } from '../../api/server';
import type { components } from '../../api/generated/openapi';
import type { Locale } from '../../lib/locale';
import { withCursor, type PageRead, type Read } from '../professionals/read';
import { isDirectoryId } from '../professionals/routes';
import { providerApiQuery, type ProviderQuery } from './providers';

// What the maintenance pages read, as the renderer (public scope: the API never sends the renderer a contact).
// Missing for a malformed id (no API call), without the renderer setting and for a provider that is not public (a
// suspended one). An API failure is passed on (the error page).

type Schemas = components['schemas'];
export type ProviderProfile = Schemas['ProviderProfile'];

/** First-page sizes of the provider list and a provider's reviews (the pages after them are "load more"). */
export const PROVIDERS_PAGE = 12;
export const PROVIDER_REVIEWS_PAGE = 10;

const missing = { kind: 'missing' } as const;

/** Every maintenance category, read once per request (the metadata and the page share it); null without the renderer. */
export const readCategories = cache(async (locale: Locale): Promise<Schemas['ServiceCategoryList'] | null> => {
  const client = rendererClient();
  return client ? client.get('/maintenance/categories', { locale }) : null;
});

/**
 * The first page of a category's providers with the cursor it was read with (none when the API refused it), or null
 * when the renderer is not configured.
 */
export async function readProviders(locale: Locale, category: string, query: ProviderQuery): Promise<{ page: Schemas['ProviderPage']; cursor?: string } | null> {
  const client = rendererClient();
  if (!client) return null;
  const read = await withCursor(query.cursor, (cursor) => client.get('/maintenance/providers', { locale, query: providerApiQuery(category, { ...query, cursor }, { limit: PROVIDERS_PAGE }) }));
  return { page: read.value, cursor: read.cursor };
}

/** One provider's profile; read once per request. */
export const readProvider = cache(async (locale: Locale, id: string): Promise<Read<ProviderProfile>> => {
  const client = rendererClient();
  if (!client || !isDirectoryId(id)) return missing;
  const result = await client.lookup('/maintenance/providers/{provider_id}', { locale, params: { provider_id: id } });
  return result.found ? { kind: 'found', body: result.body } : missing;
});

/** The first page of a provider's published reviews. */
export async function readProviderReviews(locale: Locale, id: string, cursor?: string): Promise<PageRead<Schemas['PublicReviewPage']>> {
  const client = rendererClient();
  if (!client || !isDirectoryId(id)) return missing;
  const read = await withCursor(cursor, (value) =>
    client.lookup('/maintenance/providers/{provider_id}/reviews', { locale, params: { provider_id: id }, query: { limit: PROVIDER_REVIEWS_PAGE, ...(value ? { cursor: value } : {}) } }),
  );
  return read.value.found ? { kind: 'found', body: read.value.body, cursor: read.cursor } : missing;
}
