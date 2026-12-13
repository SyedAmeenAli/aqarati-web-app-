import 'server-only';
import { cache } from 'react';
import { rendererClient } from '../../api/server';
import type { components } from '../../api/generated/openapi';
import type { Locale } from '../../lib/locale';
import { goneFromDetails, isListingId, type Gone } from './listing';

export type PropertyDetail = components['schemas']['PropertyDetail'];

export type ListingRead = { kind: 'found'; detail: PropertyDetail } | { kind: 'gone'; gone: Gone } | { kind: 'missing' };

/**
 * One listing for the detail page, read as the renderer (public scope: the API never sends the renderer a
 * contact). Missing for a non-UUID id (no API call), without the renderer setting, and for any listing that is not
 * public. Read once per request: the metadata and the page share it. An API failure is passed on (the error page).
 */
export const readListing = cache(async (locale: Locale, id: string): Promise<ListingRead> => {
  const client = rendererClient();
  if (!client || !isListingId(id)) return { kind: 'missing' };
  const result = await client.lookup('/properties/{property_id}', { locale, params: { property_id: id } });
  if (result.found) return { kind: 'found', detail: result.body };
  const gone = goneFromDetails(result.details);
  return gone ? { kind: 'gone', gone } : { kind: 'missing' };
});
