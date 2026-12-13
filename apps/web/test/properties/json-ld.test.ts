import { describe, expect, it } from 'vitest';
import type { components } from '../../src/api/generated/openapi';
import { listingJsonLd, serializeJsonLd } from '../../src/features/properties/json-ld';

type PropertyDetail = components['schemas']['PropertyDetail'];

const detail: PropertyDetail = {
  id: '0192f3a1-7b2c-7d4e-9f10-000000000101',
  title: 'Four-bedroom villa near the beach',
  price: '185000.000',
  currency: 'OMR',
  category: 'residential',
  listing_type: 'buy',
  property_type: 'villa',
  location: {
    governorate: { id: 'g', name_en: 'Muscat', name_ar: 'مسقط' },
    wilayat: { id: 'w', name_en: 'Bawshar', name_ar: 'بوشر' },
    area: { id: 'a', name_en: 'Al Khuwair', name_ar: 'الخوير' },
  },
  point: { lat: 23.5957, lng: 58.4085 },
  cover_image_url: 'https://media.example.test/p/w640.webp',
  badges: ['verified'],
  beds: 4,
  baths: 5,
  area_sqm: 420,
  land_sqm: 600,
  listed_at: '2026-10-20T06:30:00Z',
  description: 'Corner villa.',
  images: [{ id: 'i', url: 'https://media.example.test/p/w1280.webp', width: 1280, height: 853, sort_order: 0 }],
  listed_via: 'agent',
  // The renderer never gets a contact; the builder must ignore one anyway.
  contact: { display_name: 'Sample Agent', phone_e164: '+96890000001' },
  owner_view: null,
  slug: 'four-bedroom-villa-near-the-beach',
};

describe('listing JSON-LD', () => {
  it('is a RealEstateListing with the offer in OMR, the address down to the wilayat and the images', () => {
    expect(listingJsonLd(detail, 'en', '/en/properties/x/y')).toEqual({
      '@context': 'https://schema.org',
      '@type': 'RealEstateListing',
      name: 'Four-bedroom villa near the beach',
      description: 'Corner villa.',
      url: '/en/properties/x/y',
      datePosted: '2026-10-20T06:30:00Z',
      inLanguage: 'en',
      image: ['https://media.example.test/p/w1280.webp'],
      offers: { '@type': 'Offer', price: '185000.000', priceCurrency: 'OMR' },
      contentLocation: {
        '@type': 'Place',
        address: { '@type': 'PostalAddress', addressCountry: 'OM', addressRegion: 'Muscat', addressLocality: 'Bawshar' },
      },
    });
  });

  it('names places in Arabic on Arabic pages', () => {
    const ld = listingJsonLd(detail, 'ar', '/ar/properties/x/y') as { contentLocation: { address: Record<string, string> } };
    expect(ld.contentLocation.address).toMatchObject({ addressRegion: 'مسقط', addressLocality: 'بوشر' });
  });

  it('never carries a person, phone, email, point or contact field', () => {
    const text = JSON.stringify(listingJsonLd(detail, 'en', '/en/properties/x/y'));
    for (const banned of ['Sample Agent', '+968', 'telephone', 'email', 'Person', 'seller', 'agent', 'contact', 'geo', '58.4085', 'Al Khuwair']) {
      expect(text, banned).not.toContain(banned);
    }
  });

  it('serializes safely inside a script element: no tag, comment or line separator can end it', () => {
    const hostile = { ...detail, title: '</script><script>alert(1)</script><!--', description: 'a\u2028b\u2029c & d' };
    const text = serializeJsonLd(listingJsonLd(hostile, 'en', '/en/properties/x/y'));
    expect(text).not.toMatch(/[<>&\u2028\u2029]/);
    expect(JSON.parse(text).name).toBe('</script><script>alert(1)</script><!--');
    expect(JSON.parse(text).description).toBe('a\u2028b\u2029c & d');
  });
});

describe('listing JSON-LD images', () => {
  it('lists only photos on the media host', () => {
    const withForeign = { ...detail, images: [...detail.images, { id: 'x', url: 'https://other.example.test/x.webp', width: 1, height: 1, sort_order: 1 }] };
    expect((listingJsonLd(withForeign, 'en', '/x', 'https://media.example.test') as { image: string[] }).image).toEqual(['https://media.example.test/p/w1280.webp']);
  });
});
