import { createElement } from 'react';
import { renderToStaticMarkup } from 'react-dom/server';
import { describe, expect, it } from 'vitest';
import { OrgCard, type OrgCardItem } from '../../src/components/public/OrgCard';
import ar from '../../messages/ar.json';
import en from '../../messages/en.json';

const item: OrgCardItem = {
  id: '0192f3a1-7b2c-7d4e-9f10-000000000001',
  name: 'Example Firm',
  href: '/en/professionals/0192f3a1-7b2c-7d4e-9f10-000000000001/example-firm',
  logoUrl: null,
  line: 'Muscat',
  rating: null,
  reviewCount: 0,
  verified: true,
};

const render = (card: OrgCardItem, locale: 'en' | 'ar' = 'en') =>
  renderToStaticMarkup(createElement(OrgCard, { item: card, locale, texts: locale === 'ar' ? ar.cards : en.cards }));

describe('OrgCard badge', () => {
  it('shows the Verified badge by default, exactly as before', () => {
    const html = render(item);
    expect(html).toContain(`<span class="badge badge--verified">${en.cards.verified}</span>`);
    expect(html).not.toContain('badge--broker');
  });

  it('shows no badge for an unverified card without a badge', () => {
    expect(render({ ...item, verified: false })).not.toContain('class="badge');
  });

  it('shows the Aqarati Broker badge, from the existing card text, instead of Verified', () => {
    for (const locale of ['en', 'ar'] as const) {
      const html = render({ ...item, badge: 'aqarati_broker' }, locale);
      const texts = locale === 'ar' ? ar.cards : en.cards;
      expect(html).toContain(`<span class="badge badge--broker">${texts.aqaratiBroker}</span>`);
      expect(html).not.toContain('badge--verified');
    }
  });
});
