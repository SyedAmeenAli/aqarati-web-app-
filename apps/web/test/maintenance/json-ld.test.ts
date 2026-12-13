import { describe, expect, it } from 'vitest';
import { realEstateAgentJsonLd } from '../../src/features/aqarati_broker/brokers';
import { localBusinessJsonLd } from '../../src/features/maintenance/json-ld';
import { brokerProfile, providerProfile } from './fixtures';

const MEDIA = 'https://media.example.test';
const CONTACT = /telephone|email|contact|phone|9000000|9123|Sample Owner|Street 7|"geo"|"lat"/i;

describe('provider structured data (LocalBusiness)', () => {
  it('names the provider, the wilayats served and the rating, from public fields only', () => {
    const ld = localBusinessJsonLd(providerProfile, 'en', 'https://www.example.test/en/maintenance/providers/x/blue-pipe-plumbing', MEDIA);
    expect(ld).toMatchObject({
      '@context': 'https://schema.org',
      '@type': 'LocalBusiness',
      name: 'Blue Pipe Plumbing',
      url: 'https://www.example.test/en/maintenance/providers/x/blue-pipe-plumbing',
      inLanguage: 'en',
      logo: 'https://media.example.test/public/e2e/org/logo.webp',
      address: { '@type': 'PostalAddress', addressCountry: 'OM', addressRegion: 'Muscat', addressLocality: 'Bawshar' },
      areaServed: [
        { '@type': 'AdministrativeArea', name: 'Bawshar' },
        { '@type': 'AdministrativeArea', name: 'Seeb' },
      ],
      aggregateRating: { '@type': 'AggregateRating', ratingValue: 4.2, reviewCount: 9, bestRating: 5, worstRating: 1 },
    });
    expect(JSON.stringify(ld)).not.toMatch(CONTACT);
  });

  it('writes the wilayat names in Arabic, and leaves out the rating before the first review and a logo off the media host', () => {
    const ld = localBusinessJsonLd({ ...providerProfile, rating_avg: null, rating_count: 0, logo_url: 'https://evil.example/logo.png' }, 'ar', '/ar/x', MEDIA);
    expect(ld.areaServed).toEqual([
      { '@type': 'AdministrativeArea', name: 'بوشر' },
      { '@type': 'AdministrativeArea', name: 'السيب' },
    ]);
    expect(ld).not.toHaveProperty('aggregateRating');
    expect(ld).not.toHaveProperty('logo');
  });
});

describe('broker structured data (RealEstateAgent)', () => {
  it('names the broker without any contact data', () => {
    const ld = realEstateAgentJsonLd(brokerProfile, 'ar', 'https://www.example.test/ar/brokers/x/salim-a');
    expect(ld).toEqual({ '@context': 'https://schema.org', '@type': 'RealEstateAgent', name: 'Salim A.', url: 'https://www.example.test/ar/brokers/x/salim-a', inLanguage: 'ar' });
    expect(JSON.stringify(ld)).not.toMatch(CONTACT);
  });
});
