import type { components } from '../../api/generated/openapi';
import { Badge } from '../../components/public/Badge';

type PropertyDetail = components['schemas']['PropertyDetail'];

/** The badges under a listing's title: Verified, Aqarati Broker, eBroker and Featured (an admin boost). */
export function ListingBadges({
  detail,
  texts,
}: {
  detail: Pick<PropertyDetail, 'badges' | 'listed_via' | 'featured'>;
  texts: { verified: string; broker: string; ebroker: string; featured: string };
}) {
  const ebroker = detail.listed_via === 'ebroker';
  if (detail.badges.length === 0 && !ebroker && !detail.featured) return null;
  return (
    <p className="listing__badges">
      {detail.badges.includes('verified') ? <Badge tone="verified">{texts.verified}</Badge> : null}
      {detail.badges.includes('aqarati_broker') ? <Badge tone="broker">{texts.broker}</Badge> : null}
      {ebroker ? <Badge tone="featured">{texts.ebroker}</Badge> : null}
      {detail.featured ? <Badge tone="featured">{texts.featured}</Badge> : null}
    </p>
  );
}
