import { describe, expect, it } from 'vitest';
import { organizationJsonLd, projectJsonLd } from '../../src/features/professionals/json-ld';
import { serializeJsonLd } from '../../src/features/properties/json-ld';
import { profile, project } from './fixtures';

const MEDIA = 'https://media.example.test';
const banned = /telephone|phone|email|contact|mailto|tel:|\+968|9000000|cr_number|licence/i;

describe('organization JSON-LD', () => {
  it('has the name, logo, address down to the wilayat and the aggregate rating', () => {
    const ld = organizationJsonLd(profile, 'en', '/en/professionals/x/y', MEDIA);
    expect(ld).toMatchObject({
      '@context': 'https://schema.org',
      '@type': 'Organization',
      name: 'Gulf Builders',
      url: '/en/professionals/x/y',
      logo: 'https://media.example.test/public/e2e/org/logo.webp',
      address: { '@type': 'PostalAddress', addressCountry: 'OM', addressRegion: 'Muscat', addressLocality: 'Bawshar' },
      aggregateRating: { '@type': 'AggregateRating', ratingValue: 4.5, reviewCount: 12, bestRating: 5, worstRating: 1 },
    });
    expect(JSON.stringify(ld)).not.toContain('Street 12');
  });

  it('has place names in the page language', () => {
    expect(organizationJsonLd(profile, 'ar', '/ar/x', MEDIA)).toMatchObject({ address: { addressRegion: 'مسقط', addressLocality: 'بوشر' } });
  });

  it('leaves out the rating without reviews, the logo off the media host and the address without one', () => {
    const ld = organizationJsonLd({ ...profile, rating_avg: null, rating_count: 0, logo_url: 'https://evil.example/x.png', address: null }, 'en', '/u', MEDIA);
    expect(ld).not.toHaveProperty('aggregateRating');
    expect(ld).not.toHaveProperty('logo');
    expect(ld).not.toHaveProperty('address');
  });

  it('never carries a phone, an email or a contact, even when the API sends one or the text has one', () => {
    const ld = organizationJsonLd({ ...profile, bio: 'Call +968 9123 4567 or sales@gulf.example', about_us: 'CR number 1234567' }, 'en', '/u', MEDIA);
    expect(JSON.stringify(ld)).not.toMatch(banned);
    expect(JSON.stringify(ld)).not.toMatch(/9123|gulf\.example|1234567/);
  });
});

describe('project JSON-LD', () => {
  it('is a Place with the address down to the wilayat and the developer as an Organization', () => {
    const ld = projectJsonLd(project, 'en', '/en/projects/x/y', '/en/professionals/o/gulf-builders', MEDIA);
    expect(ld).toMatchObject({
      '@context': 'https://schema.org',
      '@type': 'Place',
      name: 'Bawshar Heights',
      url: '/en/projects/x/y',
      address: { '@type': 'PostalAddress', addressCountry: 'OM', addressRegion: 'Muscat', addressLocality: 'Bawshar' },
      brand: { '@type': 'Organization', name: 'Gulf Builders', url: '/en/professionals/o/gulf-builders', logo: 'https://media.example.test/public/e2e/org/logo.webp' },
    });
    expect(JSON.stringify(ld)).not.toMatch(banned);
  });
});

describe('serialising', () => {
  it('escapes markup in names so no text can end the script element', () => {
    const out = serializeJsonLd({ name: '</script><img src=x>' });
    expect(out).not.toContain('<');
    expect(JSON.parse(out).name).toBe('</script><img src=x>');
  });

  it('drops markup from a name before it reaches the structured data', () => {
    const out = serializeJsonLd(organizationJsonLd({ ...profile, name: '<img src=x onerror="1"> Gulf <b>Builders</b>' }, 'en', '/u', MEDIA));
    expect(out).not.toContain('<');
    expect(JSON.parse(out).name).toBe('Gulf Builders');
  });

  it('escapes a closing tag, a comment opener, & and the line separators', () => {
    const name = '</script><script>alert(1)</script><!-- a\u2028b\u2029c & d';
    const out = serializeJsonLd({ name });
    expect(out).not.toMatch(/[<>&\u2028\u2029]/);
    expect(JSON.parse(out).name).toBe(name);
  });
});
