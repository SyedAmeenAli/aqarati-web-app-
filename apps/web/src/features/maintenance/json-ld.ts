import type { components } from '../../api/generated/openapi';
import type { Locale } from '../../lib/locale';
import { organizationJsonLd } from '../professionals/json-ld';
import { withoutContactDetails } from '../professionals/text';

type Provider = components['schemas']['ProviderProfile'];

/**
 * Structured data of a provider's page: a schema.org LocalBusiness with the firm fields of organizationJsonLd (name,
 * description, logo from the media host, the address down to the wilayat, the aggregate rating) and the wilayats
 * served as areaServed. No phone, email, contact, registration or licence number, and no coordinates.
 */
export function localBusinessJsonLd(provider: Provider, locale: Locale, url: string, mediaOrigin: string | null = null): Record<string, unknown> {
  const name = (place: { name_en: string; name_ar: string }) => withoutContactDetails(locale === 'ar' ? place.name_ar : place.name_en);
  return {
    ...organizationJsonLd(provider, locale, url, mediaOrigin),
    '@type': 'LocalBusiness',
    ...(provider.service_area.length > 0 ? { areaServed: provider.service_area.map((wilayat) => ({ '@type': 'AdministrativeArea', name: name(wilayat) })) } : {}),
  };
}
