import type { components } from '../../api/generated/openapi';
import type { Locale } from '../../lib/locale';
import type { Messages } from '../../lib/messages';
import { plainText } from '../../features/professionals/text';
import { Badge } from './Badge';
import { Icon } from '../shell/Icon';
import { representativePhoto } from '../../lib/representative';
import { Price } from './Price';

type PropertyListItem = components['schemas']['PropertyListItem'];
type LocationName = components['schemas']['LocationName'];

const name = (place: LocationName, locale: Locale) => (locale === 'ar' ? place.name_ar : place.name_en);

export function locationLine({ governorate, wilayat, area }: PropertyListItem['location'], locale: Locale): string {
  return [area, wilayat, governorate]
    .filter((place): place is LocationName => place !== null)
    .map((place) => name(place, locale))
    .join(locale === 'ar' ? '، ' : ', ');
}

export function propertyHref(item: Pick<PropertyListItem, 'id' | 'slug'>, locale: Locale): string {
  const slug = item.slug ? `/${encodeURIComponent(item.slug)}` : '';
  return `/${locale}/properties/${encodeURIComponent(item.id)}${slug}`;
}

/** A listing in a grid: named by its title (aria-labelledby), with price, place and badges. No contact details. */
export function PropertyCard({ item, locale, texts, headingLevel = 3 }: { item: PropertyListItem; locale: Locale; texts: Messages['cards']; headingLevel?: 2 | 3 }) {
  const titleId = `property-${item.id}`;
  const Heading = headingLevel === 2 ? 'h2' : 'h3';
  const deal = { buy: texts.forSale, rent: texts.forRent, invest: texts.invest }[item.listing_type];
  return (
    <article className="property-card" aria-labelledby={titleId}>
      <div className="property-card__media">
        {item.cover_image_url ? (
          // eslint-disable-next-line @next/next/no-img-element -- media host images; next/image adds an inline style the CSP blocks
          <img className="property-card__image" src={item.cover_image_url} alt="" width={640} height={480} loading="lazy" decoding="async" />
        ) : (
          <>
            {/* eslint-disable-next-line @next/next/no-img-element -- a local representative photograph */}
            <img className="property-card__image" src={representativePhoto(item.property_type === 'villa' && item.listing_type === 'invest' ? 'resort' : item.property_type, item.id)} alt="" width={640} height={480} loading="lazy" decoding="async" />
            <span className="property-card__rep">{texts.representativeImage}</span>
          </>
        )}
        <span className="property-card__deal-chip">{deal}</span>
      </div>
      <div className="property-card__body">
        <Heading id={titleId} className="property-card__title">
          <a href={propertyHref(item, locale)}>{plainText(item.title)}</a>
        </Heading>
        <p className="property-card__price">
          <Price amount={item.price} locale={locale} />
        </p>
        <p className="property-card__place">
          <Icon name="pin" />
          {locationLine(item.location, locale)}
        </p>
        {item.beds !== null || item.baths !== null || item.area_sqm !== null ? (
          <ul className="property-card__facts">
            {item.beds !== null ? (
              <li>
                <Icon name="bed" />
                <span className="visually-hidden">{texts.bedrooms}: </span>
                {item.beds}
              </li>
            ) : null}
            {item.baths !== null ? (
              <li>
                <svg className="icon" viewBox="0 0 24 24" width="24" height="24" aria-hidden="true" focusable="false" fill="none" stroke="currentColor" strokeWidth="1.6" strokeLinecap="round" strokeLinejoin="round">
                  <path d="M4 12h16v2.5a4.5 4.5 0 0 1-4.5 4.5h-7A4.5 4.5 0 0 1 4 14.5z" />
                  <path d="M7 12V6.5A2.5 2.5 0 0 1 9.5 4 2.5 2.5 0 0 1 12 6.5M6.5 19l-1 2M17.5 19l1 2" />
                </svg>
                <span className="visually-hidden">{texts.bathrooms}: </span>
                {item.baths}
              </li>
            ) : null}
            {item.area_sqm !== null ? (
              <li>
                <Icon name="area" />
                <span className="visually-hidden">{texts.builtUp}: </span>
                {texts.sqm.replace('{count}', String(item.area_sqm))}
              </li>
            ) : null}
          </ul>
        ) : null}
        <span className="property-card__go" aria-hidden="true">
          <Icon name="arrow" />
        </span>
        {item.badges.length > 0 || item.featured ? (
          <p className="property-card__badges">
            {item.badges.includes('verified') ? <Badge tone="verified">{texts.verified}</Badge> : null}
            {item.badges.includes('aqarati_broker') ? <Badge tone="broker">{texts.aqaratiBroker}</Badge> : null}
            {item.featured ? <Badge tone="featured">{texts.featured}</Badge> : null}
          </p>
        ) : null}
      </div>
    </article>
  );
}
