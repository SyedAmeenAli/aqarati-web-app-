import 'server-only';
import { cache } from 'react';
import { rendererClient } from '../../api/server';
import type { components } from '../../api/generated/openapi';
import type { Locale } from '../../lib/locale';
import { withCursor, type Read } from '../professionals/read';
import { isDirectoryId } from '../professionals/routes';

// What the broker pages read, as the renderer (public scope: the API never sends the renderer a contact). Missing for
// a malformed id (no API call), without the renderer setting and for a broker that is not public (a pending, rejected,
// suspended or ended grant). An API failure is passed on (the error page).

type Schemas = components['schemas'];
export type BrokerProfile = Schemas['AqaratiBrokerProfile'];

/** First-page sizes of the directory and of a broker's listings. */
export const BROKERS_PAGE = 12;
export const BROKER_LISTINGS_PAGE = 12;

const missing = { kind: 'missing' } as const;

/** A page of the directory with the cursor it was read with (none when the API refused it); null without the renderer. */
export async function readBrokers(locale: Locale, cursor?: string): Promise<{ page: Schemas['AqaratiBrokerPage']; cursor?: string } | null> {
  const client = rendererClient();
  if (!client) return null;
  const read = await withCursor(cursor, (value) => client.get('/aqarati-brokers', { locale, query: { limit: BROKERS_PAGE, ...(value ? { cursor: value } : {}) } }));
  return { page: read.value, cursor: read.cursor };
}

/** One broker's profile; read once per request (the metadata and the page share it). */
export const readBroker = cache(async (locale: Locale, id: string): Promise<Read<BrokerProfile>> => {
  const client = rendererClient();
  if (!client || !isDirectoryId(id)) return missing;
  const result = await client.lookup('/aqarati-brokers/{broker_id}', { locale, params: { broker_id: id } });
  return result.found ? { kind: 'found', body: result.body } : missing;
});

/** A page of the broker's public listings (GET /properties?broker_id=), with the cursor it was read with. */
export async function readBrokerListings(locale: Locale, id: string, cursor?: string): Promise<{ page: Schemas['PropertyPage']; cursor?: string } | null> {
  const client = rendererClient();
  if (!client || !isDirectoryId(id)) return null;
  const read = await withCursor(cursor, (value) => client.get('/properties', { locale, query: { broker_id: id, limit: BROKER_LISTINGS_PAGE, ...(value ? { cursor: value } : {}) } }));
  return { page: read.value, cursor: read.cursor };
}
