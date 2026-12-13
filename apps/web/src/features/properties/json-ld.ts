import type { components } from '../../api/generated/openapi';
import type { Locale } from '../../lib/locale';
import { isMediaUrl } from './listing';

type PropertyDetail = components['schemas']['PropertyDetail'];

/**
 * Structured data of a listing page (architecture 124.2): a schema.org RealEstateListing with the offer in OMR, the
 * address down to the wilayat and the photos (media host URLs only). Built field by field from public data only: no
 * person, phone, email or contact, and no coordinates in this block (the T330 scanner also checks the page source).
 */
export function listingJsonLd(detail: PropertyDetail, locale: Locale, url: string, mediaOrigin: string | null = null): Record<string, unknown> {
  const name = (place: { name_en: string; name_ar: string }) => (locale === 'ar' ? place.name_ar : place.name_en);
  return {
    '@context': 'https://schema.org',
    '@type': 'RealEstateListing',
    name: detail.title,
    description: detail.description,
    url,
    datePosted: detail.listed_at,
    inLanguage: locale,
    image: detail.images.filter((image) => isMediaUrl(image.url, mediaOrigin)).map((image) => image.url),
    offers: { '@type': 'Offer', price: detail.price, priceCurrency: 'OMR' },
    contentLocation: {
      '@type': 'Place',
      address: {
        '@type': 'PostalAddress',
        addressCountry: 'OM',
        addressRegion: name(detail.location.governorate),
        addressLocality: name(detail.location.wilayat),
      },
    },
  };
}

/**
 * JSON for a <script type="application/ld+json"> element: <, >, & and the line separators are written as \u
 * escapes, so no text from a listing can end the element or open a comment. JSON.parse reads the same values.
 */
export function serializeJsonLd(value: unknown): string {
  return JSON.stringify(value).replace(/[<>&\u2028\u2029]/g, (char) => `\\u${char.charCodeAt(0).toString(16).padStart(4, '0')}`);
}
