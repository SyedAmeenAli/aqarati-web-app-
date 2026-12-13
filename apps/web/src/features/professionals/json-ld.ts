import type { components } from '../../api/generated/openapi';
import type { Locale } from '../../lib/locale';
import { isMediaUrl } from '../properties/listing';
import { withoutContactDetails } from './text';
import { truncateByCodePoint } from './truncate';

/** A firm's or a maintenance provider's profile: the structured data uses the public fields they share. */
type Profile = components['schemas']['ProfessionalProfile'] | components['schemas']['ProviderProfile'];
type Project = components['schemas']['ProjectDetail'];
type Names = { name_en: string; name_ar: string };

const DESCRIPTION_CHARS = 300;

/**
 * Structured data of a firm's page: a schema.org Organization with its name, logo (media host only), the address
 * down to the wilayat (no street, no coordinates) and the aggregate rating. Built field by field from public data:
 * no phone, email, contact, registration or licence number, and free text goes through withoutContactDetails.
 */
export function organizationJsonLd(profile: Profile, locale: Locale, url: string, mediaOrigin: string | null = null): Record<string, unknown> {
  const name = (place: Names) => (locale === 'ar' ? place.name_ar : place.name_en);
  const description = profile.bio ? truncateByCodePoint(withoutContactDetails(profile.bio).replace(/\s+/g, ' ').trim(), DESCRIPTION_CHARS) : '';
  const rated = profile.rating_count > 0 && profile.rating_avg !== null && profile.rating_avg >= 0 && profile.rating_avg <= 5;
  return {
    '@context': 'https://schema.org',
    '@type': 'Organization',
    name: withoutContactDetails(profile.name),
    url,
    inLanguage: locale,
    ...(description ? { description } : {}),
    ...(profile.logo_url && isMediaUrl(profile.logo_url, mediaOrigin) ? { logo: profile.logo_url } : {}),
    ...(profile.address
      ? { address: { '@type': 'PostalAddress', addressCountry: 'OM', addressRegion: name(profile.address.governorate), addressLocality: name(profile.address.wilayat) } }
      : {}),
    ...(rated ? { aggregateRating: { '@type': 'AggregateRating', ratingValue: profile.rating_avg, reviewCount: profile.rating_count, bestRating: 5, worstRating: 1 } } : {}),
  };
}

/**
 * Structured data of a project page: a schema.org Place with the address down to the wilayat and the developer as
 * an Organization (schema.org has no developer property for a Place; brand names the firm behind it). No
 * coordinates, no contact.
 */
export function projectJsonLd(project: Project, locale: Locale, url: string, developerUrl: string, mediaOrigin: string | null = null): Record<string, unknown> {
  const name = (place: Names) => (locale === 'ar' ? place.name_ar : place.name_en);
  const { professional } = project;
  return {
    '@context': 'https://schema.org',
    '@type': 'Place',
    name: withoutContactDetails(project.name),
    url,
    inLanguage: locale,
    address: { '@type': 'PostalAddress', addressCountry: 'OM', addressRegion: name(project.location_names.governorate), addressLocality: name(project.location_names.wilayat) },
    brand: {
      '@type': 'Organization',
      name: withoutContactDetails(professional.name),
      url: developerUrl,
      ...(professional.logo_url && isMediaUrl(professional.logo_url, mediaOrigin) ? { logo: professional.logo_url } : {}),
    },
  };
}
