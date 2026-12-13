import type { components } from '../../api/generated/openapi';
import type { OrgCardItem } from '../../components/public/OrgCard';
import { formatCount } from '../../lib/format';
import type { Locale } from '../../lib/locale';
import { canonicalDetailPath } from '../professionals/routes';
import { formatDate, withoutContactDetails } from '../professionals/text';

// The Aqarati Broker directory and profile pages: /<locale>/brokers and /<locale>/brokers/<grant id>/<slug>. A broker
// is shown by display name only; the profile's contact (null for the renderer anyway) is never read.

export type BrokerSummary = components['schemas']['AqaratiBrokerSummary'];

export const brokerHref = (broker: Pick<BrokerSummary, 'broker_id' | 'slug'>, locale: Locale) => canonicalDetailPath('brokers', locale, broker.broker_id, broker.slug);

/** "Listings: 2 · Member since 15 March 2026" in the page language. */
export function brokerLine(broker: Pick<BrokerSummary, 'active_listing_count' | 'member_since'>, locale: Locale, template: string): string {
  return template.replace('{count}', formatCount(broker.active_listing_count, locale)).replace('{date}', formatDate(broker.member_since, locale));
}

/** A broker for OrgCard: the Aqarati Broker badge in place of Verified, no logo, no rating on the card. */
export function brokerCardItem(broker: BrokerSummary, locale: Locale, texts: { cardLine: string }): OrgCardItem {
  return {
    id: broker.broker_id,
    name: withoutContactDetails(broker.display_name),
    href: brokerHref(broker, locale),
    logoUrl: null,
    line: brokerLine(broker, locale, texts.cardLine),
    rating: null,
    reviewCount: 0,
    verified: true,
    badge: 'aqarati_broker',
    coverKind: 'broker',
  };
}

/** Structured data of a broker's page: a schema.org RealEstateAgent by display name. No contact of any kind. */
export function realEstateAgentJsonLd(broker: Pick<BrokerSummary, 'display_name'>, locale: Locale, url: string): Record<string, unknown> {
  return { '@context': 'https://schema.org', '@type': 'RealEstateAgent', name: withoutContactDetails(broker.display_name), url, inLanguage: locale };
}
