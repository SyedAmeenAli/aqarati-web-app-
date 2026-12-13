import { call, type ApiClient } from '../../../api/client';
import type { components } from '../../../api/generated/openapi';
import type { OrgCardItem } from '../OrgCard';
import type { Locale } from '../../../lib/locale';
import { brokerCardItem, type BrokerSummary } from '../../../features/aqarati_broker/brokers';
import { providerApiQuery, providerCardItem, type ProviderCard, type ProviderQuery } from '../../../features/maintenance/providers';
import { orgCardItem, type TypeTexts } from '../../../features/professionals/cards';
import { apiQuery, type DirectoryQuery } from '../../../features/professionals/directory';
import type { Page } from '../../../features/professionals/pager';
import type { ProfessionalCard } from '../../../features/professionals/read';

// One directory list (DirectoryResults, DirectoryMap) for three APIs: the Development & Building firms, the providers
// of a maintenance category and the Aqarati Brokers. The page passes a source (plain data, so a server page can hand it
// to the client component); the list reads its pages and turns each card into an OrgCard and its map pins.

export type DirectorySource =
  | { kind: 'professionals'; query: DirectoryQuery; lines: TypeTexts }
  | { kind: 'providers'; category: string; query: ProviderQuery; categoryNames: Record<string, string> }
  | { kind: 'brokers'; lines: { cardLine: string } };

export type DirectoryCard = ProfessionalCard | ProviderCard | BrokerSummary;

type LatLng = components['schemas']['GeoPoint'];

export interface DirectoryEntry {
  id: string;
  item: OrgCardItem;
  /** The map pins of the entry: a firm's office and projects, a provider's office, none for a broker. */
  pins: LatLng[];
}

/** The id of a card of any source (a broker's is its grant id). */
export const cardId = (card: DirectoryCard): string => ('broker_id' in card ? card.broker_id : card.id);

export function directoryEntry(source: DirectorySource, card: DirectoryCard, locale: Locale, mediaOrigin: string | null): DirectoryEntry {
  switch (source.kind) {
    case 'professionals': {
      const firm = card as ProfessionalCard;
      return { id: firm.id, item: orgCardItem(firm, locale, source.lines, mediaOrigin), pins: firm.pins.map(({ lat, lng }) => ({ lat, lng })) };
    }
    case 'providers': {
      const provider = card as ProviderCard;
      return { id: provider.id, item: providerCardItem(provider, locale, source.categoryNames, mediaOrigin), pins: provider.location ? [{ lat: provider.location.lat, lng: provider.location.lng }] : [] };
    }
    case 'brokers': {
      const broker = card as BrokerSummary;
      return { id: broker.broker_id, item: brokerCardItem(broker, locale, source.lines), pins: [] };
    }
  }
}

/** A page of the source: the next page (cursor) or the map's visible box (bbox), never both. */
export function loadDirectoryPage(api: ApiClient, source: DirectorySource, { cursor, bbox, limit }: { cursor?: string; bbox?: string; limit?: number }): Promise<Page<DirectoryCard>> {
  switch (source.kind) {
    case 'professionals':
      return call(api.GET('/professionals', { params: { query: apiQuery({ ...source.query, cursor }, { bbox, limit }) } }));
    case 'providers':
      return call(api.GET('/maintenance/providers', { params: { query: providerApiQuery(source.category, { ...source.query, cursor }, { bbox, limit }) } }));
    case 'brokers':
      return call(api.GET('/aqarati-brokers', { params: { query: { ...(cursor ? { cursor } : {}), ...(limit ? { limit } : {}) } } }));
  }
}
