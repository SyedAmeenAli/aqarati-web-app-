import { createElement } from 'react';
import { renderToStaticMarkup } from 'react-dom/server';
import { describe, expect, it } from 'vitest';
import type { components } from '../../src/api/generated/openapi';
import { galleryStep } from '../../src/features/professionals/gallery';
import { PortfolioSection } from '../../src/features/professionals/PortfolioSection';
import { ServicesChips } from '../../src/features/professionals/ServicesChips';
import ar from '../../messages/ar.json';
import en from '../../messages/en.json';

type PortfolioItem = components['schemas']['PortfolioItem'];
type Service = components['schemas']['ProfessionalService'];

const MEDIA = 'https://media.example.test';
const id = (n: number) => `0192f3a1-7b2c-7d4e-9f10-${String(n).padStart(12, '0')}`;
const muscat = { id: id(10), name_en: 'Muscat', name_ar: 'مسقط' };
const bawshar = { id: id(20), name_en: 'Bawshar', name_ar: 'بوشر' };

const item = (n: number, photos: number, title = `Villa ${n}`): PortfolioItem => ({
  id: id(900 + n),
  title,
  description: null,
  location_names: { governorate: muscat, wilayat: bawshar, area: null },
  year: 2024,
  photos: Array.from({ length: photos }, (_, i) => ({ id: id(950 + n * 10 + i), url: `${MEDIA}/public/portfolio/${n}/${i}/w1280.webp`, width: 1280, height: 853, sort_order: i })),
});

const section = (items: PortfolioItem[], locale: 'en' | 'ar' = 'en') =>
  renderToStaticMarkup(createElement(PortfolioSection, { items, locale, mediaOrigin: MEDIA, texts: (locale === 'ar' ? ar : en).professionals, listingTexts: (locale === 'ar' ? ar : en).listing }));

describe('Portfolio section', () => {
  it('is hidden when the company has no portfolio', () => {
    expect(section([])).toBe('');
  });

  it('shows a grid with lazy images at the size the API gave, in English and Arabic', () => {
    for (const locale of ['en', 'ar'] as const) {
      const html = section([item(1, 3), item(2, 1)], locale);
      expect(html).toContain(`>${(locale === 'ar' ? ar : en).professionals.portfolio}</h2>`);
      expect(html.match(/<img /g)).toHaveLength(2);
      expect(html).toContain('loading="lazy"');
      expect(html).toContain('width="1280"');
      expect(html).toContain('height="853"');
      expect(html).toContain(`src="${MEDIA}/public/portfolio/1/0/w1280.webp"`);
    }
  });

  it('shows the title and place as text, never as HTML', () => {
    const html = section([item(3, 1, '<img src=x onerror="window.__xss = 9"> Tower')]);
    expect(html).not.toContain('<img src=x');
    expect(html).not.toContain('&lt;img');
    expect(html).not.toContain('onerror');
    expect(html).toContain('Tower');
    expect(html).toContain('Bawshar, Muscat');
  });

  it('never shows a photo from another host', () => {
    const outside = item(4, 1);
    outside.photos[0]!.url = 'https://evil.example/p.webp';
    const html = section([outside]);
    expect(html).not.toContain('evil.example');
  });
});

describe('Gallery keys', () => {
  it('moves to the next and previous photo, mirrored in right-to-left', () => {
    expect(galleryStep(0, 3, 'ArrowRight', 'ltr')).toBe(1);
    expect(galleryStep(0, 3, 'ArrowLeft', 'ltr')).toBe(2);
    expect(galleryStep(0, 3, 'ArrowLeft', 'rtl')).toBe(1);
    expect(galleryStep(2, 3, 'ArrowRight', 'ltr')).toBe(0);
    expect(galleryStep(1, 3, 'Home', 'ltr')).toBe(0);
    expect(galleryStep(1, 3, 'End', 'rtl')).toBe(2);
  });

  it('ignores any other key and a single photo', () => {
    expect(galleryStep(1, 3, 'Enter', 'ltr')).toBeNull();
    expect(galleryStep(0, 1, 'ArrowRight', 'ltr')).toBe(0);
  });
});

const service = (n: number, name_en: string, name_ar: string): Service => ({ id: id(980 + n), professional_type: 'construction', name_en, name_ar });

describe('Services chips', () => {
  it('are hidden when the company offers none', () => {
    expect(renderToStaticMarkup(createElement(ServicesChips, { services: [], locale: 'en', title: en.professionals.services }))).toBe('');
  });

  it('show each service in the page language, in the order the API gave', () => {
    const services = [service(1, 'Villa construction', 'بناء الفلل'), service(2, 'Renovation', 'الترميم')];
    const enHtml = renderToStaticMarkup(createElement(ServicesChips, { services, locale: 'en', title: en.professionals.services }));
    expect(enHtml.indexOf('Villa construction')).toBeLessThan(enHtml.indexOf('Renovation'));
    expect(enHtml).not.toContain('بناء');
    const arHtml = renderToStaticMarkup(createElement(ServicesChips, { services, locale: 'ar', title: ar.professionals.services }));
    expect(arHtml).toContain('بناء الفلل');
    expect(arHtml).toContain(`>${ar.professionals.services}</h2>`);
  });
});
